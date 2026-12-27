import { env } from '../config/env.js';
import { store } from '../db/store.js';
import { canUseFreeTier, recordFreeTierUse, tripFreeTierLimit } from './freeTierGuard.js';

let customTestSender = null;

export function setEmailSenderForTests(fn) {
  customTestSender = typeof fn === 'function' ? fn : null;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmail({ toEmail, toName = '', subject, htmlContent, textContent }) {
  if (!toEmail) return { delivered: false, reason: 'no_recipient' };

  if (!canUseFreeTier('email')) {
    return { delivered: false, reason: 'free_tier_limit_reached' };
  }

  if (customTestSender) {
    try {
      const testRes = await customTestSender({ toEmail, toName, subject, htmlContent, textContent });
      if (testRes?.delivered) {
        recordFreeTierUse('email');
        return { delivered: true };
      }
      if (testRes?.limitReached) {
        tripFreeTierLimit('email', 'test_limit');
        return { delivered: false, reason: 'free_tier_limit_reached' };
      }
      return { delivered: false, reason: testRes?.reason || 'test_send_failed' };
    } catch (err) {
      return { delivered: false, reason: err?.message || 'test_exception' };
    }
  }

  if (!env.BREVO_API_KEY) {
    recordFreeTierUse('email');
    console.log(`[Email-DevFallback] Subject: ${subject}\n${textContent || ''}`);
    return { delivered: false, reason: 'brevo_not_configured' };
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': env.BREVO_API_KEY
      },
      body: JSON.stringify({
        sender: {
          name: env.BREVO_SENDER_NAME,
          email: env.BREVO_SENDER_EMAIL
        },
        to: [{ email: toEmail, name: toName || toEmail }],
        subject,
        htmlContent,
        textContent
      })
    });

    if (res.status === 402 || res.status === 429) {
      tripFreeTierLimit('email', `http_${res.status}`);
      return { delivered: false, reason: 'free_tier_limit_reached' };
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error('[Brevo Error]', res.status, body.slice(0, 200));
      return { delivered: false, reason: `brevo_status_${res.status}` };
    }
    recordFreeTierUse('email');
    return { delivered: true };
  } catch (err) {
    console.error('[Brevo Exception]', err.message);
    return { delivered: false, reason: 'network_error' };
  }
}

function computeNextRetryDate(attempts = 1, reason = '') {
  if (reason === 'free_tier_limit_reached') {
    const now = new Date();
    const nextUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5, 0);
    return new Date(nextUtcMidnight);
  }
  const delayMinutes = [2, 10, 30, 120, 360][Math.min(Math.max(0, attempts - 1), 4)] || 120;
  return new Date(Date.now() + delayMinutes * 60 * 1000);
}

export async function sendEmailWithRetry({
  dedupeKey,
  kind,
  toEmail,
  toName = '',
  subject,
  htmlContent,
  textContent
}) {
  if (!toEmail) return { delivered: false, queued: false, reason: 'no_recipient' };

  try {
    const res = await sendEmail({ toEmail, toName, subject, htmlContent, textContent });
    if (res.delivered) {
      console.info(`[Email] Sent kind=${kind} key=${dedupeKey}`);
      return { delivered: true, queued: false };
    }

    const shouldQueue =
      env.IS_PROD ||
      Boolean(customTestSender) ||
      res.reason === 'free_tier_limit_reached' ||
      res.reason === 'network_error' ||
      String(res.reason || '').startsWith('brevo_status_');

    if (shouldQueue && dedupeKey) {
      const nextAttemptAt = computeNextRetryDate(1, res.reason);
      await store.enqueueEmailRetry({
        dedupeKey,
        kind,
        toEmail,
        toName,
        subject,
        htmlContent,
        textContent,
        reason: res.reason,
        nextAttemptAt
      });
      console.warn(`[Email Retry Queued] kind=${kind} key=${dedupeKey} reason=${res.reason}`);
      return { delivered: false, queued: true, reason: res.reason };
    }

    return { delivered: false, queued: false, reason: res.reason };
  } catch (err) {
    console.error(`[Email Dispatch Error] kind=${kind} key=${dedupeKey} error=${err?.message || 'unknown'}`);
    return { delivered: false, queued: false, reason: 'unexpected_error' };
  }
}

export async function processPendingEmailQueue() {
  if (!canUseFreeTier('email')) return { processed: 0, sent: 0 };
  const due = await store.listDueEmailQueue(10);
  let sent = 0;

  for (const item of due) {
    if (!canUseFreeTier('email')) break;
    const res = await sendEmail({
      toEmail: item.toEmail,
      toName: item.toName,
      subject: item.subject,
      htmlContent: item.htmlContent,
      textContent: item.textContent
    });

    if (res.delivered) {
      await store.markEmailQueueSent(item._id);
      sent += 1;
    } else {
      const nextAttempts = Number(item.attempts || 0) + 1;
      const failed = nextAttempts >= 6;
      await store.rescheduleEmailQueue(item._id, {
        attempts: nextAttempts,
        reason: res.reason,
        nextAttemptAt: computeNextRetryDate(nextAttempts, res.reason),
        failed
      });
    }
  }

  return { processed: due.length, sent };
}

export function startEmailRetryWorker() {
  const timer = setInterval(() => {
    processPendingEmailQueue().catch((err) => {
      console.error('[Email Retry Worker Error]', err?.message || 'unknown');
    });
  }, 5 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

export async function sendOtpEmail({ toEmail, toName, otp, purpose }) {
  const purposeLabel =
    purpose === 'signup'
      ? 'Verify your R.A.K.S.H.A account'
      : purpose === 'reset'
      ? 'Reset your R.A.K.S.H.A password'
      : 'Your R.A.K.S.H.A login verification code';

  return sendEmail({
    toEmail,
    toName,
    subject: `${purposeLabel}: ${otp}`,
    textContent: `Your R.A.K.S.H.A verification code is ${otp}. It expires in 10 minutes. Never share this code with anyone.`,
    htmlContent: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#F6F7F9;color:#1F2937;">
        <div style="background:#16233F;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;">
          <strong style="font-size:18px;">R.A.K.S.H.A</strong>
          <div style="font-size:12px;color:#9FB4CE;">Confidential Support Verification</div>
        </div>
        <div style="background:#fff;padding:24px;border:1px solid #E2E8F0;border-top:none;border-radius:0 0 12px 12px;">
          <h2 style="margin:0 0 8px;color:#16233F;font-size:18px;">${escapeHtml(purposeLabel)}</h2>
          <p style="margin:0 0 18px;font-size:14px;color:#64748B;">Use the 4-digit verification code below within 10 minutes:</p>
          <div style="background:#E1F0EF;color:#0A5C5B;font-family:monospace;font-size:28px;font-weight:700;letter-spacing:8px;text-align:center;padding:14px;border-radius:10px;margin-bottom:18px;">${escapeHtml(otp)}</div>
          <p style="margin:0;font-size:12px;color:#64748B;">If you did not request this, you can safely ignore this email.</p>
        </div>
      </div>
    `
  });
}

// Receipt email (ONLY sent to verified victim email; NEVER includes PIN, password, or internal notes)
export async function sendReceiptEmail({ toEmail, toName = '', receipt }) {
  if (!toEmail || !receipt?.refId) return { delivered: false, queued: false, reason: 'missing_fields' };

  const proofList =
    Array.isArray(receipt.incident?.proofFileNames) && receipt.incident.proofFileNames.length > 0
      ? receipt.incident.proofFileNames.join(', ')
      : 'Not provided';
  const agentLine = receipt.assignedAgent?.name
    ? `${receipt.assignedAgent.name} (${receipt.assignedAgent.role || 'Support Agent'})`
    : 'Pending assignment (Human review queue)';

  const textContent = [
    'Complaint Acknowledgement / शिकायत पावती',
    `Reference ID: ${receipt.refId}`,
    `Date & Time (IST): ${receipt.submittedAtIst}`,
    `Status: ${receipt.status}`,
    '',
    '1. Victim Details',
    `Name: ${receipt.victim?.name || 'Not provided'}`,
    `Contact: ${receipt.victim?.contact || 'Not provided'}`,
    `Contact Verified: ${receipt.victim?.contactVerified || 'Unverified'}`,
    `City / State: ${receipt.victim?.cityState || 'Not provided'}`,
    '',
    '2. Suspect Details',
    `Name (if known): ${receipt.suspect?.name || 'Not provided'}`,
    `Platform: ${receipt.suspect?.platform || 'Not provided'}`,
    `ID / Number: ${receipt.suspect?.identifier || 'Not provided'}`,
    `Profile Link: ${receipt.suspect?.profileLink || 'Not provided'}`,
    '',
    '3. Incident & Support Summary',
    `Incident Date: ${receipt.incident?.date || 'Not provided'}`,
    `Incident Type: ${receipt.incident?.type || 'Not provided'}`,
    `Proof Files: ${proofList}`,
    `Description: ${receipt.incident?.description || 'Not provided'}`,
    `Assigned Agent & Role: ${agentLine}`,
    '',
    '4. Important Next Steps',
    `1. Keep your Reference ID (${receipt.refId}) safe.`,
    '2. Never share your secret 6-digit Tracking PIN or password with anyone.',
    '3. Do not delete threatening chats, call logs, URLs, or screenshots.',
    '4. Do not send money or respond to extortion demands.',
    '5. Also file an official report at https://cybercrime.gov.in.',
    '',
    'Cyber Crime Helpline: 1930 | Emergency Police: 112',
    receipt.disclaimer || 'This is not an FIR or a government/police document.'
  ].join('\n');

  const htmlContent = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;padding:20px;background:#ffffff;color:#1F2937;border:1px solid #CBD5E1;">
      <div style="border-bottom:2px solid #16233F;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:16px;font-weight:700;color:#16233F;">R.A.K.S.H.A — Complaint Acknowledgement / शिकायत पावती</div>
        <div style="font-size:12px;color:#64748B;">https://raksha.website</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:14px;">
        <tr>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;"><strong>Reference ID:</strong> ${escapeHtml(receipt.refId)}</td>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;"><strong>Date &amp; Time:</strong> ${escapeHtml(receipt.submittedAtIst)}</td>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;"><strong>Status:</strong> ${escapeHtml(receipt.status)}</td>
        </tr>
      </table>

      <div style="font-size:12px;font-weight:700;color:#16233F;border-bottom:1px solid #16233F;padding-bottom:3px;margin-bottom:6px;">1. VICTIM DETAILS</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;width:22%;color:#16233F;">Name</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;width:28%;">${escapeHtml(receipt.victim?.name || 'Not provided')}</td>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;width:22%;color:#16233F;">Contact Verified</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;width:28%;">${escapeHtml(receipt.victim?.contactVerified || 'Unverified')}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">Contact</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;">${escapeHtml(receipt.victim?.contact || 'Not provided')}</td>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">City / State</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;">${escapeHtml(receipt.victim?.cityState || 'Not provided')}</td>
        </tr>
      </table>

      <div style="font-size:12px;font-weight:700;color:#16233F;border-bottom:1px solid #16233F;padding-bottom:3px;margin-bottom:6px;">2. SUSPECT DETAILS</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;width:22%;color:#16233F;">Name (if known)</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;width:28%;">${escapeHtml(receipt.suspect?.name || 'Not provided')}</td>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;width:22%;color:#16233F;">Platform</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;width:28%;">${escapeHtml(receipt.suspect?.platform || 'Not provided')}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">ID / Number</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;">${escapeHtml(receipt.suspect?.identifier || 'Not provided')}</td>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">Profile Link</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;word-break:break-word;">${escapeHtml(receipt.suspect?.profileLink || 'Not provided')}</td>
        </tr>
      </table>

      <div style="font-size:12px;font-weight:700;color:#16233F;border-bottom:1px solid #16233F;padding-bottom:3px;margin-bottom:6px;">3. INCIDENT &amp; SUPPORT SUMMARY</div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px;">
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;width:22%;color:#16233F;">Incident Date</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;width:28%;">${escapeHtml(receipt.incident?.date || 'Not provided')}</td>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;width:22%;color:#16233F;">Incident Type</th>
          <td style="border:1px solid #CBD5E1;padding:6px 8px;width:28%;">${escapeHtml(receipt.incident?.type || 'Not provided')}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">Proof Files</th>
          <td colspan="3" style="border:1px solid #CBD5E1;padding:6px 8px;">${escapeHtml(proofList)}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">Description</th>
          <td colspan="3" style="border:1px solid #CBD5E1;padding:6px 8px;white-space:pre-wrap;">${escapeHtml(receipt.incident?.description || 'Not provided')}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:6px 8px;color:#16233F;">Assigned Agent</th>
          <td colspan="3" style="border:1px solid #CBD5E1;padding:6px 8px;">${escapeHtml(agentLine)}</td>
        </tr>
      </table>

      <div style="font-size:12px;font-weight:700;color:#16233F;border-bottom:1px solid #16233F;padding-bottom:3px;margin-bottom:6px;">4. IMPORTANT NEXT STEPS</div>
      <ol style="margin:4px 0 14px;padding-left:18px;font-size:12px;line-height:1.5;">
        <li>Keep your Reference ID (<strong>${escapeHtml(receipt.refId)}</strong>) safe.</li>
        <li>Never share your secret 6-digit Tracking PIN or password with anyone.</li>
        <li>Do not delete threatening chats, call logs, URLs, or screenshots.</li>
        <li>Do not send money or respond to extortion demands.</li>
        <li>Also file an official report at <strong>cybercrime.gov.in</strong>.</li>
      </ol>

      <div style="border-top:1px solid #16233F;padding-top:10px;font-size:12px;">
        <div style="background:#F8FAFC;border:1px solid #CBD5E1;padding:7px 10px;margin-bottom:8px;">
          <strong>Cyber Crime Helpline:</strong> 1930 &nbsp;|&nbsp; <strong>Emergency Police:</strong> 112 &nbsp;|&nbsp; <strong>Portal:</strong> cybercrime.gov.in
        </div>
        <div style="text-align:center;font-weight:700;color:#16233F;">
          ${escapeHtml(receipt.disclaimer || 'This is not an FIR or a government/police document.')}
        </div>
      </div>
    </div>
  `;

  return sendEmailWithRetry({
    dedupeKey: `receipt:${receipt.refId}`,
    kind: 'victim_receipt',
    toEmail,
    toName,
    subject: 'Confirmation of your request',
    htmlContent,
    textContent
  });
}

// Neutral lock-screen-safe Status Update email (NEVER includes description, suspect info, internal notes, or PIN)
export async function sendStatusUpdateEmail({ toEmail, refId, status, updatedAtIst, dedupeKey }) {
  if (!toEmail || !refId || !status) return { delivered: false, queued: false, reason: 'missing_fields' };

  const textContent = [
    'Status Update on Your Request',
    `Reference ID: ${refId}`,
    `New Status: ${status}`,
    `Updated On (IST): ${updatedAtIst}`,
    '',
    'For safety, private details are not included in this email. You can check updates using your Reference ID and Tracking PIN at:',
    `${env.PUBLIC_APP_URL}/track`,
    '',
    'Cyber Crime Helpline: 1930 | Emergency Police: 112 | Official Portal: cybercrime.gov.in',
    'This is not an FIR or a government/police document.'
  ].join('\n');

  const htmlContent = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;padding:20px;background:#ffffff;color:#1F2937;border:1px solid #CBD5E1;">
      <div style="border-bottom:2px solid #16233F;padding-bottom:10px;margin-bottom:14px;">
        <strong style="font-size:16px;color:#16233F;">Update on your request</strong>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;">
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:7px 10px;width:38%;color:#16233F;">Reference ID</th>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;font-family:monospace;font-weight:700;">${escapeHtml(refId)}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:7px 10px;color:#16233F;">Current Status</th>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;font-weight:700;color:#16233F;">${escapeHtml(status)}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:7px 10px;color:#16233F;">Date &amp; Time (IST)</th>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;">${escapeHtml(updatedAtIst)}</td>
        </tr>
      </table>
      <p style="margin:0 0 12px;font-size:12.5px;color:#475569;">
        For privacy, case details are omitted from email alerts. Sign in or enter your Reference ID + 6-digit PIN on the Track Case page to view details.
      </p>
      <div style="margin-bottom:14px;">
        <a href="${escapeHtml(`${env.PUBLIC_APP_URL}/track?ref=${encodeURIComponent(refId)}`)}" style="display:inline-block;background:#16233F;color:#ffffff;text-decoration:none;padding:9px 15px;border-radius:6px;font-size:12.5px;font-weight:600;">
          Open Case Tracker
        </a>
      </div>
      <div style="border-top:1px solid #CBD5E1;padding-top:10px;font-size:11.5px;color:#475569;">
        Cyber Crime Helpline: <strong>1930</strong> &nbsp;|&nbsp; Emergency: <strong>112</strong> &nbsp;|&nbsp; Official Portal: <strong>cybercrime.gov.in</strong>
        <div style="margin-top:6px;font-weight:700;color:#16233F;">This is not an FIR or a government/police document.</div>
      </div>
    </div>
  `;

  return sendEmailWithRetry({
    dedupeKey: dedupeKey || `status:${refId}:${status}`,
    kind: 'victim_status',
    toEmail,
    subject: 'Update on your request',
    htmlContent,
    textContent
  });
}

// Redacted Admin Notification Alert (NEVER includes victim name, contact, description, suspect details, or filenames)
export async function sendAdminNotificationEmail({ kind, typeLabel, refOrChatId, timestampIst, dedupeKey }) {
  const adminEmail = env.ADMIN_NOTIFY_EMAIL;
  if (!adminEmail) return { delivered: false, queued: false, reason: 'admin_notify_email_not_set' };

  const adminUrl = `${env.PUBLIC_APP_URL}/admin`;
  const agentUrl = `${env.PUBLIC_APP_URL}/agent`;
  const subject =
    kind === 'admin_chat'
      ? `R.A.K.S.H.A Alert: Human Chat Request (${refOrChatId})`
      : `R.A.K.S.H.A Alert: New Complaint (${refOrChatId})`;
  const idLabel = kind === 'admin_chat' ? 'Chat Session ID' : 'Reference ID';

  const textContent = [
    subject,
    `Type: ${typeLabel}`,
    `${idLabel}: ${refOrChatId}`,
    `Date & Time (IST): ${timestampIst}`,
    '',
    `Open Admin Panel (Login Required): ${adminUrl}`,
    `Open Agent Portal (Login Required): ${agentUrl}`,
    '',
    'For survivor safety and privacy, personal details, descriptions, suspect information, and attachments are never included in alert emails.'
  ].join('\n');

  const htmlContent = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;padding:20px;background:#ffffff;color:#1F2937;border:1px solid #CBD5E1;">
      <div style="border-bottom:2px solid #16233F;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:16px;font-weight:700;color:#16233F;">R.A.K.S.H.A Operations Alert</div>
        <div style="font-size:12px;color:#64748B;">Action Requested (Sign-in Required)</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:7px 10px;width:38%;color:#16233F;">Request Type</th>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;font-weight:700;color:#16233F;">${escapeHtml(typeLabel)}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:7px 10px;color:#16233F;">${escapeHtml(idLabel)}</th>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;font-family:monospace;font-weight:700;">${escapeHtml(refOrChatId)}</td>
        </tr>
        <tr>
          <th style="border:1px solid #CBD5E1;background:#F8FAFC;text-align:left;padding:7px 10px;color:#16233F;">Date &amp; Time (IST)</th>
          <td style="border:1px solid #CBD5E1;padding:7px 10px;">${escapeHtml(timestampIst)}</td>
        </tr>
      </table>

      <div style="margin-bottom:14px;">
        <a href="${escapeHtml(adminUrl)}" style="display:inline-block;background:#16233F;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:6px;font-size:13px;font-weight:700;margin-right:8px;">
          Open Admin Panel (Login Required)
        </a>
        <a href="${escapeHtml(agentUrl)}" style="display:inline-block;background:#ffffff;color:#16233F;border:1px solid #16233F;text-decoration:none;padding:9px 14px;border-radius:6px;font-size:12.5px;font-weight:600;">
          Open Agent Portal
        </a>
      </div>

      <p style="margin:0;font-size:11.5px;color:#64748B;">
        Privacy Rule: Victim name, contact, incident description, suspect details, and proof files are excluded from notification emails. Log in to review securely.
      </p>
    </div>
  `;

  return sendEmailWithRetry({
    dedupeKey: dedupeKey || `${kind}:${refOrChatId}`,
    kind,
    toEmail: adminEmail,
    subject,
    htmlContent,
    textContent
  });
}
