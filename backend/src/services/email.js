import { env } from '../config/env.js';
import { canUseFreeTier, recordFreeTierUse, tripFreeTierLimit } from './freeTierGuard.js';

export async function sendEmail({ toEmail, toName = '', subject, htmlContent, textContent }) {
  if (!toEmail) return { delivered: false, reason: 'no_recipient' };

  if (!canUseFreeTier('email')) {
    return { delivered: false, reason: 'free_tier_limit_reached' };
  }

  if (!env.BREVO_API_KEY) {
    recordFreeTierUse('email');
    console.log(`[Email-DevFallback] To: ${toEmail} | Subject: ${subject}\n${textContent || ''}`);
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
      console.error('[Brevo Error]', res.status, body);
      return { delivered: false, reason: `brevo_status_${res.status}` };
    }
    recordFreeTierUse('email');
    return { delivered: true };
  } catch (err) {
    console.error('[Brevo Exception]', err.message);
    return { delivered: false, reason: 'network_error' };
  }
}

export async function sendOtpEmail({ toEmail, toName, otp, purpose }) {
  const purposeLabel =
    purpose === 'signup'
      ? 'Verify your R.A.K.S.H.A account'
      : purpose === 'reset'
      ? 'Reset your R.A.K.S.H.A password'
      : 'Your R.A.K.S.H.A login verification code';

  const result = await sendEmail({
    toEmail,
    toName,
    subject: `${purposeLabel}: ${otp}`,
    textContent: `Your R.A.K.S.H.A verification code is ${otp}. It expires in 10 minutes. Never share this code with anyone.`,
    htmlContent: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#F6F7F9;color:#1F2937;">
        <div style="background:#16233F;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;">
          <strong style="font-size:18px;">R.A.K.S.H.A</strong>
          <div style="font-size:12px;color:#9FB4CE;">Confidential Cyber Harassment Support</div>
        </div>
        <div style="background:#fff;padding:24px;border:1px solid #E2E8F0;border-top:none;border-radius:0 0 12px 12px;">
          <h2 style="margin:0 0 8px;color:#16233F;font-size:18px;">${purposeLabel}</h2>
          <p style="margin:0 0 18px;font-size:14px;color:#64748B;">Use the 4-digit verification code below within 10 minutes:</p>
          <div style="background:#E1F0EF;color:#0A5C5B;font-family:monospace;font-size:28px;font-weight:700;letter-spacing:8px;text-align:center;padding:14px;border-radius:10px;margin-bottom:18px;">${otp}</div>
          <p style="margin:0;font-size:12px;color:#64748B;">If you did not request this, you can safely ignore this email.</p>
        </div>
      </div>
    `
  });

  return result;
}

export async function sendStatusUpdateEmail({ toEmail, refId, status, note }) {
  if (!toEmail) return { delivered: false };
  return sendEmail({
    toEmail,
    subject: `R.A.K.S.H.A Update — Case ${refId} is now ${status}`,
    textContent: `Your R.A.K.S.H.A case ${refId} status changed to "${status}".${note ? `\n\nAgent note: ${note}` : ''}\n\nVisit https://raksha.website/track to view full guidance.`,
    htmlContent: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#F6F7F9;color:#1F2937;">
        <div style="background:#16233F;color:#fff;padding:18px 22px;border-radius:12px 12px 0 0;">
          <strong style="font-size:18px;">R.A.K.S.H.A</strong>
          <div style="font-size:12px;color:#9FB4CE;">Case Status Notification</div>
        </div>
        <div style="background:#fff;padding:24px;border:1px solid #E2E8F0;border-top:none;border-radius:0 0 12px 12px;">
          <p style="margin:0 0 10px;font-size:14px;">Case Reference: <strong style="font-family:monospace;">${refId}</strong></p>
          <p style="margin:0 0 14px;font-size:14px;">Current Status: <strong style="color:#0E7C7B;">${status}</strong></p>
          ${note ? `<div style="background:#F6F7F9;padding:12px 14px;border-radius:8px;font-size:13px;margin-bottom:14px;"><strong>Agent update:</strong> ${note}</div>` : ''}
          <p style="margin:0;font-size:12.5px;color:#64748B;">Log in to your R.A.K.S.H.A Dashboard or use your Reference ID + Tracking PIN on the Track Case page for full details.</p>
        </div>
      </div>
    `
  });
}
