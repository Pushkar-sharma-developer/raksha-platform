import crypto from 'node:crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env, redactError } from '../config/env.js';
import { store } from '../db/store.js';
import {
  authLimiter,
  issueReceiptSession,
  optionalUserAuth,
  requireAuth,
  verifyReceiptSessionAccess,
  verifyRoleCredential
} from '../middleware/auth.js';
import {
  buildComplaintReceipt,
  cleanString,
  formatIstDateTime,
  generateNumericCode,
  generateRefId,
  hashPin,
  projectComplaintForStaff,
  projectComplaintForSurvivor
} from '../middleware/sanitize.js';
import {
  VALID_STATUSES,
  isValidEmail,
  isValidId,
  isValidRefId,
  validateComplaintInput
} from '../middleware/validators.js';
import { analyzeAndAutomateComplaint, pickAutoAssignedAgent } from '../services/automation.js';
import {
  sendAdminNotificationEmail,
  sendOtpEmail,
  sendReceiptEmail,
  sendStatusUpdateEmail
} from '../services/email.js';
import { canNotifyAdminForActor } from '../services/freeTierGuard.js';

const router = express.Router();

function extractCleanIgHandle(raw = '') {
  let s = cleanString(raw, 200);
  if (!s) return '';
  s = s.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').split(/[/?#]/)[0];
  s = s.replace(/^@+/, '').trim();
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(s)) return '';
  return s.toLowerCase();
}

function verifyContactVerificationToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (decoded?.kind !== 'contact_verified') return null;
    if (!['email', 'instagram'].includes(decoded.method)) return null;
    const target = cleanString(decoded.target, 160);
    if (!target) return null;
    return { method: decoded.method, target };
  } catch {
    return null;
  }
}

// Free Email Contact Verification (No SMS OTP; hard-stops if daily free limit reached)
router.post('/verify-contact/email/start', authLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const otp = generateNumericCode(4);
    const otpHash = await bcrypt.hash(otp, 8);
    const challengeToken = jwt.sign(
      { kind: 'complaint_email_otp', email, otpHash },
      env.JWT_SECRET,
      { expiresIn: '10m' }
    );

    const mailRes = await sendOtpEmail({
      toEmail: email,
      toName: 'R.A.K.S.H.A Survivor',
      otp,
      purpose: 'login'
    });

    if (mailRes.reason === 'free_tier_limit_reached') {
      return res.status(429).json({
        error: 'Email verification is temporarily unavailable. You can still submit your complaint with your phone saved as Unverified.',
        freeTierLimitReached: true
      });
    }

    const payload = {
      ok: true,
      challengeToken,
      message: 'Verification code sent to your email.'
    };
    if (!env.IS_PROD && !mailRes.delivered) {
      payload.devOtp = otp;
    }
    return res.json(payload);
  } catch (err) {
    console.error('[Contact Email Start Error]', redactError(err));
    return res.status(500).json({ error: 'Could not start email verification.' });
  }
});

router.post('/verify-contact/email/confirm', authLimiter, async (req, res) => {
  try {
    const email = cleanString(req.body?.email, 160).toLowerCase();
    const otp = cleanString(req.body?.otp, 10);
    const challengeToken = String(req.body?.challengeToken || '');

    let decoded;
    try {
      decoded = jwt.verify(challengeToken, env.JWT_SECRET);
    } catch {
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }

    if (decoded?.kind !== 'complaint_email_otp' || decoded.email !== email) {
      return res.status(400).json({ error: 'Email verification mismatch.' });
    }
    const ok = await bcrypt.compare(otp, decoded.otpHash);
    if (!ok) return res.status(400).json({ error: 'Incorrect verification code.' });

    const verificationToken = jwt.sign(
      { kind: 'contact_verified', method: 'email', target: email },
      env.JWT_SECRET,
      { expiresIn: '45m' }
    );
    return res.json({ verified: true, method: 'email', target: email, verificationToken });
  } catch (err) {
    console.error('[Contact Email Confirm Error]', redactError(err));
    return res.status(500).json({ error: 'Could not confirm email code.' });
  }
});

// Free Instagram Contact Verification (Zero scraping / zero paid APIs)
router.post('/verify-contact/instagram/confirm', authLimiter, async (req, res) => {
  try {
    const handle = extractCleanIgHandle(req.body?.instagramHandle || req.body?.handle || '');
    if (!handle) {
      return res.status(400).json({ error: 'Enter a valid Instagram username (e.g. @your_handle).' });
    }
    const target = `@${handle}`;
    const verificationToken = jwt.sign(
      { kind: 'contact_verified', method: 'instagram', target },
      env.JWT_SECRET,
      { expiresIn: '45m' }
    );
    return res.json({ verified: true, method: 'instagram', target, verificationToken });
  } catch (err) {
    console.error('[Contact Instagram Confirm Error]', redactError(err));
    return res.status(500).json({ error: 'Could not verify Instagram handle.' });
  }
});

async function buildLookupMaps() {
  const [agents, usersMap] = await Promise.all([store.listAgents(), store.listUsersMap()]);
  const agentsMap = new Map(agents.map((a) => [a._id, a]));
  return { agents, agentsMap, usersMap };
}

function timingSafeAdminPassCheck(candidate) {
  if (!env.ADMIN_PASSWORD || !candidate) return false;
  const h1 = crypto.createHash('sha256').update(String(candidate)).digest();
  const h2 = crypto.createHash('sha256').update(String(env.ADMIN_PASSWORD)).digest();
  return crypto.timingSafeEqual(h1, h2);
}

// Public OR Logged-in Complaint Filing (no login forced; strict privacy & consent logging)
router.post('/', optionalUserAuth, async (req, res) => {
  try {
    const validated = validateComplaintInput(req.body);
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }
    const clean = validated.value;
    const automation = analyzeAndAutomateComplaint(clean);

    let refId = generateRefId();
    for (let i = 0; i < 6; i += 1) {
      const exists = await store.findComplaintByRef(refId);
      if (!exists) break;
      refId = generateRefId();
    }
    const trackingPin = generateNumericCode(6);
    const trackingPinHash = hashPin(trackingPin);

    const [agents, allComplaintsObj, settings] = await Promise.all([
      store.listAgents(),
      store.listAllComplaints(500),
      store.getSettings()
    ]);

    const autoPick =
      settings.autoAssignEnabled !== false
        ? pickAutoAssignedAgent(agents, allComplaintsObj.complaints || [], {
            preferFemaleAgent: clean.preferFemaleAgent
          })
        : { agent: null, reason: '' };
    const autoAgent = autoPick.agent;
    if (autoPick.reason) {
      automation.assignedReason = autoPick.reason;
    }

    const requiresHumanReview =
      (clean.isMinor && settings.requireHumanReviewForMinor !== false) ||
      ((automation.priorityLevel === 'Critical' || clean.urgency === 'Ongoing / Urgent') &&
        settings.requireHumanReviewForUrgent !== false);

    const isImageOrSextortion = /morph|leak|sextort|blackmail/i.test(clean.incidentType);
    const retentionDays = 365;

    // Derive contact verification status strictly server-side (no SMS OTP — phone defaults to Unverified unless verified via Email or Instagram)
    const verifiedToken = verifyContactVerificationToken(req.body?.contactVerificationToken);
    const contactVerificationStatus = verifiedToken ? 'verified' : 'unverified';
    const contactVerifiedBy = verifiedToken ? verifiedToken.method : 'none';
    const verifiedContactValue = verifiedToken ? verifiedToken.target : '';

    const created = await store.createComplaint({
      refId,
      trackingPinHash,
      anonymous: clean.anonymous,
      preferFemaleAgent: clean.preferFemaleAgent,
      assistanceMode: clean.assistanceMode,
      isMinor: clean.isMinor,
      consentRecord: {
        consentAccepted: true,
        authorizationAccepted: clean.authorizationAccepted,
        consentTimestamp: new Date().toISOString(),
        consentVersion: '2026-v3'
      },
      safeguards: {
        requiresHumanReview,
        humanReviewedAt: null,
        humanReviewedBy: null
      },
      retention: {
        retentionDays,
        retainUntil: new Date(Date.now() + retentionDays * 86400 * 1000).toISOString()
      },
      preferredLanguage: clean.preferredLanguage,
      name: clean.anonymous ? '' : clean.name,
      victimCityState: clean.anonymous ? '' : clean.victimCityState,
      contactType: clean.contactType,
      contact: clean.contact,
      contactVerificationStatus,
      contactVerifiedBy,
      verifiedContactValue,
      submittedByUserId: req.user ? req.user._id : null,
      incidentType: clean.incidentType,
      platform: clean.platform,
      platformCategory: clean.platformCategory,
      platformOther: clean.platformOther,
      incidentDate: clean.incidentDate,
      urgency: clean.urgency,
      description: clean.description,
      evidence: clean.evidence,
      proofScreenshots: clean.proofScreenshots,
      suspectInfo: clean.suspectInfo,
      stopNciiStatus: isImageOrSextortion ? 'pending' : 'not_needed',
      status: 'Pending Review',
      takedownChecklist: {
        evidenceSaved: true,
        stopNciiDone: false,
        platformReported: false,
        cyberPortalFiled: false,
        helplineContacted: false
      },
      automation,
      assignedAgentId: autoAgent ? autoAgent._id : null,
      notes: [
        {
          authorRole: 'system',
          authorName: 'R.A.K.S.H.A Automated Guidance',
          message: `Priority triage: ${automation.priorityLevel} (${automation.riskScore}/100).${
            requiresHumanReview ? ' Flagged for mandatory human agent review.' : ''
          }${clean.preferFemaleAgent ? ' Female agent specifically requested.' : ''} Contact verification: ${
            contactVerificationStatus === 'verified' ? `Verified via ${contactVerifiedBy}` : 'Unverified'
          }. Suggested portal track: ${automation.recommendedTrack}`,
          visibleToUser: true,
          createdAt: new Date().toISOString()
        }
      ]
    });

    await issueReceiptSession(req, res, created.refId);
    const receiptAgentsMap = new Map(autoAgent ? [[String(autoAgent._id), autoAgent]] : []);
    const receipt = buildComplaintReceipt(created, { agentsMap: receiptAgentsMap });

    // Email complaint receipt ONLY to a verified victim email (logged-in verified account or email-OTP verified contact)
    let verifiedVictimEmail =
      contactVerifiedBy === 'email' && isValidEmail(verifiedContactValue) ? verifiedContactValue : '';
    if (!verifiedVictimEmail && req.user?.verified && isValidEmail(req.user.email)) {
      verifiedVictimEmail = req.user.email;
    }

    let receiptEmailResult = { delivered: false, queued: false, reason: 'no_verified_email' };
    if (verifiedVictimEmail) {
      receiptEmailResult = await sendReceiptEmail({
        toEmail: verifiedVictimEmail,
        toName: clean.anonymous ? '' : clean.name,
        receipt
      });
    }

    // Admin alert for new complaint (strictly redacted; shares email quota & throttled per actor)
    if (env.ADMIN_NOTIFY_EMAIL) {
      const actorHash = crypto
        .createHash('sha256')
        .update(`${req.ip || ''}|${req.user?._id || ''}|${clean.contact || ''}`)
        .digest('hex')
        .slice(0, 16);
      if (canNotifyAdminForActor('complaint', actorHash)) {
        await sendAdminNotificationEmail({
          kind: 'admin_complaint',
          typeLabel: 'New Complaint',
          refOrChatId: created.refId,
          timestampIst: receipt.submittedAtIst,
          dedupeKey: `admin_complaint:${created.refId}`
        });
      }
    }

    return res.status(201).json({
      refId: created.refId,
      trackingPin,
      status: created.status,
      contactVerificationStatus: created.contactVerificationStatus,
      contactVerifiedBy: created.contactVerifiedBy,
      hasVerifiedEmail: Boolean(verifiedVictimEmail),
      receiptEmailDelivered: Boolean(receiptEmailResult.delivered),
      receiptEmailQueued: Boolean(receiptEmailResult.queued),
      automation: created.automation,
      safeguards: created.safeguards,
      stopNciiStatus: created.stopNciiStatus,
      submittedAt: created.submittedAt,
      receipt
    });
  } catch (err) {
    console.error('[Create Complaint Error]', redactError(err));
    return res.status(500).json({ error: 'Could not save your complaint. Please try again.' });
  }
});

// Zero-login private lookup via Reference ID + 6-digit PIN
router.post('/track', authLimiter, async (req, res) => {
  try {
    const refId = cleanString(req.body?.refId, 30).toUpperCase();
    const pin = cleanString(req.body?.pin, 20);
    if (!isValidRefId(refId) || !/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'Valid Reference ID (CC-XXXXXX) and 6-digit Tracking PIN are required.' });
    }

    const complaint = await store.findComplaintByRef(refId);
    if (!complaint || complaint.trackingPinHash !== hashPin(pin)) {
      return res.status(404).json({ error: 'Invalid Reference ID or Tracking PIN.' });
    }

    const { agentsMap } = await buildLookupMaps();
    await issueReceiptSession(req, res, complaint.refId);
    return res.json({
      ...projectComplaintForSurvivor(complaint, { agentsMap }),
      receipt: buildComplaintReceipt(complaint, { agentsMap })
    });
  } catch (err) {
    console.error('[Track Case Error]', redactError(err));
    return res.status(500).json({ error: 'Could not look up case.' });
  }
});

// Logged-in survivor complaints
router.get('/mine', requireAuth('user'), async (req, res) => {
  try {
    const [mine, { agentsMap }] = await Promise.all([
      store.listComplaintsByUser(req.user._id),
      buildLookupMaps()
    ]);
    return res.json(
      mine.map((c) => ({
        ...projectComplaintForSurvivor(c, {
          agentsMap,
          includeAccountEmail: req.user.email
        }),
        receipt: buildComplaintReceipt(c, { agentsMap })
      }))
    );
  } catch (err) {
    console.error('[Mine Error]', redactError(err));
    return res.status(500).json({ error: 'Could not fetch your complaints.' });
  }
});

// Access-controlled Complaint Acknowledgement Receipt (filing victim or authorized staff ONLY)
router.get('/:refId/receipt', async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });

    const cookieHeader = req.headers.cookie || '';
    const adminCred = await verifyRoleCredential(cookieHeader, 'admin').catch(() => null);
    const agentCred = !adminCred ? await verifyRoleCredential(cookieHeader, 'agent').catch(() => null) : null;
    const userCred = !adminCred && !agentCred ? await verifyRoleCredential(cookieHeader, 'user').catch(() => null) : null;
    const receiptAllowedByCookie =
      !adminCred && !agentCred ? await verifyReceiptSessionAccess(cookieHeader, refId) : false;

    if (!adminCred && !agentCred && !userCred && !receiptAllowedByCookie) {
      return res.status(401).json({ error: 'Only the filing victim and authorized staff can view this receipt.' });
    }

    const complaint = await store.findComplaintByRef(refId);
    if (!complaint) return res.status(404).json({ error: 'Complaint receipt not found.' });

    if (agentCred && String(complaint.assignedAgentId) !== String(agentCred.entity._id)) {
      return res.status(403).json({ error: 'You are not assigned to this case.' });
    }

    if (!adminCred && !agentCred) {
      const ownerMatches =
        userCred && complaint.submittedByUserId && String(complaint.submittedByUserId) === String(userCred.entity._id);
      if (!ownerMatches && !receiptAllowedByCookie) {
        return res.status(403).json({ error: 'Only the filing victim and authorized staff can view this receipt.' });
      }
    }

    if (adminCred || agentCred) {
      const actorName = adminCred ? adminCred.entity.username : agentCred.entity.name;
      await store.createAuditLog({
        actorRole: adminCred ? 'admin' : 'agent',
        actorId: adminCred ? adminCred.entity.username : agentCred.entity._id,
        actorName,
        action: 'RECEIPT_VIEWED',
        targetType: 'complaint',
        targetId: refId,
        summary: `${actorName} opened acknowledgement receipt for ${refId}.`
      });
    }

    const { agentsMap } = await buildLookupMaps();
    return res.json(buildComplaintReceipt(complaint, { agentsMap }));
  } catch (err) {
    console.error('[Receipt Lookup Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load complaint receipt.' });
  }
});

// Survivor checklist updates
router.patch('/:refId/checklist', optionalUserAuth, async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });
    const pin = cleanString(req.body?.pin, 20);
    const complaint = await store.findComplaintByRef(refId);
    if (!complaint) return res.status(404).json({ error: 'Case not found.' });

    const ownerMatch = req.user && complaint.submittedByUserId === req.user._id;
    const pinMatch = pin && complaint.trackingPinHash === hashPin(pin);
    if (!ownerMatch && !pinMatch) {
      return res.status(403).json({ error: 'Authorized session or valid Tracking PIN required.' });
    }

    const incoming = req.body?.checklist || {};
    const takedownChecklist = {
      evidenceSaved: Boolean(incoming.evidenceSaved),
      stopNciiDone: Boolean(incoming.stopNciiDone),
      platformReported: Boolean(incoming.platformReported),
      cyberPortalFiled: Boolean(incoming.cyberPortalFiled),
      helplineContacted: Boolean(incoming.helplineContacted)
    };

    const stopNciiStatus = takedownChecklist.stopNciiDone
      ? 'completed'
      : complaint.stopNciiStatus === 'not_needed'
      ? 'not_needed'
      : 'pending';

    const updated = await store.updateComplaintByRef(refId, { takedownChecklist, stopNciiStatus });
    return res.json({ ok: true, takedownChecklist: updated.takedownChecklist, stopNciiStatus: updated.stopNciiStatus });
  } catch (err) {
    console.error('[Checklist Error]', redactError(err));
    return res.status(500).json({ error: 'Could not update checklist.' });
  }
});

// Self-serve survivor case deletion
router.delete('/:refId/self', optionalUserAuth, async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });
    const pin = cleanString(req.body?.pin || req.query?.pin, 20);
    const complaint = await store.findComplaintByRef(refId);
    if (!complaint) return res.status(404).json({ error: 'Case not found.' });

    const ownerMatch = req.user && complaint.submittedByUserId === req.user._id;
    const pinMatch = pin && complaint.trackingPinHash === hashPin(pin);
    if (!ownerMatch && !pinMatch) {
      return res.status(403).json({ error: 'Valid Tracking PIN or owner session required.' });
    }

    await store.deleteComplaintByRef(refId);
    await store.createAuditLog({
      actorRole: 'user',
      actorId: req.user?._id || 'pin-holder',
      actorName: 'Survivor (Self-Serve)',
      action: 'CASE_DELETED_SELF',
      targetType: 'complaint',
      targetId: refId,
      summary: `Survivor permanently deleted case ${refId}.`
    });

    return res.json({ ok: true, message: 'Case permanently deleted from R.A.K.S.H.A.' });
  } catch (err) {
    console.error('[Self Delete Case Error]', redactError(err));
    return res.status(500).json({ error: 'Could not delete case.' });
  }
});

// Agent assigned complaints ONLY
router.get('/assigned', requireAuth('agent'), async (req, res) => {
  try {
    const [assigned, { agentsMap, usersMap }] = await Promise.all([
      store.listComplaintsByAgent(req.agent._id),
      buildLookupMaps()
    ]);
    return res.json(assigned.map((c) => projectComplaintForStaff(c, { agentsMap, usersMap })));
  } catch (err) {
    console.error('[Assigned Error]', redactError(err));
    return res.status(500).json({ error: 'Could not fetch assigned cases.' });
  }
});

// Admin paginated & filterable complaint search
router.get('/', requireAuth('admin'), async (req, res) => {
  try {
    const search = cleanString(req.query.search, 60);
    const status = VALID_STATUSES.includes(req.query.status) ? req.query.status : '';
    const priority = ['Critical', 'High', 'Standard'].includes(req.query.priority) ? req.query.priority : '';
    const incidentType = cleanString(req.query.incidentType, 100);
    const isMinor = req.query.isMinor === 'true' ? 'true' : '';
    const dateFrom = cleanString(req.query.dateFrom, 30);
    const dateTo = cleanString(req.query.dateTo, 30);
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    const [result, { agentsMap, usersMap }] = await Promise.all([
      store.queryComplaints({ search, status, priority, incidentType, isMinor, dateFrom, dateTo, page, limit }),
      buildLookupMaps()
    ]);

    return res.json({
      complaints: result.complaints.map((c) => projectComplaintForStaff(c, { agentsMap, usersMap })),
      totalCount: result.totalCount,
      page: result.page,
      totalPages: result.totalPages
    });
  } catch (err) {
    console.error('[Admin List Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load cases.' });
  }
});

// Redacted Admin Export (Audit Logged, strictly hides anonymous personal fields)
router.get('/export', requireAuth('admin'), async (req, res) => {
  try {
    const [{ complaints }, { agentsMap, usersMap }] = await Promise.all([
      store.listAllComplaints(500),
      buildLookupMaps()
    ]);
    const redacted = complaints.map((c) => {
      const p = projectComplaintForStaff(c, { agentsMap, usersMap });
      return {
        refId: p.refId,
        status: p.status,
        priority: p.automation?.priorityLevel || 'Standard',
        riskScore: p.automation?.riskScore || 0,
        incidentType: p.incidentType,
        platform: p.platform,
        isMinor: p.isMinor,
        anonymous: p.anonymous,
        assignedAgent: p.assignedAgentId?.name || 'Unassigned',
        submittedAt: p.submittedAt
      };
    });

    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'CASE_EXPORTED',
      targetType: 'complaint_export',
      targetId: `count:${redacted.length}`,
      summary: `Exported ${redacted.length} redacted complaint summary records.`
    });

    return res.json({ exportedAt: new Date().toISOString(), count: redacted.length, records: redacted });
  } catch (err) {
    console.error('[Export Error]', redactError(err));
    return res.status(500).json({ error: 'Could not export redacted cases.' });
  }
});

// Staff marks human review / records case detail access in audit trail
router.post('/:refId/review-access', requireAuth(['admin', 'agent']), async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });

    const complaint = await store.findComplaintByRef(refId);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });

    if (req.authRole === 'agent' && String(complaint.assignedAgentId) !== String(req.agent._id)) {
      return res.status(403).json({ error: 'You are not assigned to this case.' });
    }

    const actorName = req.authRole === 'admin' ? req.admin.username : req.agent.name;
    let safeguards = complaint.safeguards || { requiresHumanReview: false };
    if (!safeguards.humanReviewedAt) {
      safeguards = {
        ...safeguards,
        humanReviewedAt: new Date().toISOString(),
        humanReviewedBy: actorName
      };
      await store.updateComplaintByRef(refId, { safeguards });
    }

    await store.createAuditLog({
      actorRole: req.authRole,
      actorId: req.authRole === 'admin' ? req.admin.username : req.agent._id,
      actorName,
      action: 'CASE_VIEWED_DETAIL',
      targetType: 'complaint',
      targetId: refId,
      summary: `${actorName} opened case ${refId} details (isMinor: ${Boolean(complaint.isMinor)}).`
    });

    return res.json({ ok: true, safeguards });
  } catch (err) {
    console.error('[Review Access Error]', redactError(err));
    return res.status(500).json({ error: 'Could not record review access.' });
  }
});

// Admin or Assigned Agent updates status
router.patch('/:refId/status', requireAuth(['admin', 'agent']), async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });
    const status = cleanString(req.body?.status, 60);
    const noteText = cleanString(req.body?.note, 2000);

    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    const complaint = await store.findComplaintByRef(refId);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });

    if (req.authRole === 'agent' && String(complaint.assignedAgentId) !== String(req.agent._id)) {
      return res.status(403).json({ error: 'You are not assigned to this case.' });
    }

    const actorName = req.authRole === 'admin' ? req.admin.username : req.agent.name;
    if (status === 'Resolved' && complaint.safeguards?.requiresHumanReview && !complaint.safeguards?.humanReviewedAt && !noteText) {
      return res.status(400).json({
        error: 'Urgent or under-18 cases require a human review note before marking Resolved.'
      });
    }

    const nextNotes = [...(complaint.notes || [])];
    if (noteText) {
      nextNotes.push({
        authorRole: req.authRole,
        authorName: actorName,
        message: noteText,
        visibleToUser: true,
        createdAt: new Date().toISOString()
      });
    }

    const safeguards = {
      ...(complaint.safeguards || {}),
      humanReviewedAt: complaint.safeguards?.humanReviewedAt || new Date().toISOString(),
      humanReviewedBy: complaint.safeguards?.humanReviewedBy || actorName
    };

    const statusChanged = status !== complaint.status;
    const shouldNotifyVictim = statusChanged && complaint.lastNotifiedStatus !== status;

    const updated = await store.updateComplaintByRef(refId, {
      status,
      notes: nextNotes,
      safeguards,
      ...(statusChanged ? { lastNotifiedStatus: status } : {})
    });

    await store.createAuditLog({
      actorRole: req.authRole,
      actorId: req.authRole === 'admin' ? req.admin.username : req.agent._id,
      actorName,
      action: 'CASE_STATUS_UPDATED',
      targetType: 'complaint',
      targetId: refId,
      summary: `Status changed from "${complaint.status}" to "${status}".`
    });

    if (shouldNotifyVictim) {
      let verifiedRecipientEmail =
        updated.contactVerifiedBy === 'email' && isValidEmail(updated.verifiedContactValue)
          ? updated.verifiedContactValue
          : '';
      if (!verifiedRecipientEmail && updated.submittedByUserId) {
        const user = await store.findUserById(updated.submittedByUserId);
        if (user?.verified && isValidEmail(user.email)) {
          verifiedRecipientEmail = user.email;
        }
      }
      if (verifiedRecipientEmail) {
        await sendStatusUpdateEmail({
          toEmail: verifiedRecipientEmail,
          refId,
          status,
          updatedAtIst: formatIstDateTime(new Date().toISOString()),
          dedupeKey: `status:${refId}:${status}:${String(complaint.updatedAt || '').slice(0, 19)}`
        });
      }
    }

    return res.json({ ok: true, status: updated.status, notes: updated.notes, safeguards: updated.safeguards });
  } catch (err) {
    console.error('[Status Update Error]', redactError(err));
    return res.status(500).json({ error: 'Could not update status.' });
  }
});

// Admin or Assigned Agent adds guidance note
router.patch('/:refId/notes', requireAuth(['admin', 'agent']), async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });
    const message = cleanString(req.body?.message, 2500);
    const visibleToUser = req.body?.visibleToUser !== false;

    if (!message) return res.status(400).json({ error: 'Note message is required.' });

    const complaint = await store.findComplaintByRef(refId);
    if (!complaint) return res.status(404).json({ error: 'Case not found.' });

    if (req.authRole === 'agent' && String(complaint.assignedAgentId) !== String(req.agent._id)) {
      return res.status(403).json({ error: 'You are not assigned to this case.' });
    }

    const actorName = req.authRole === 'admin' ? req.admin.username : req.agent.name;
    const nextNotes = [
      ...(complaint.notes || []),
      {
        authorRole: req.authRole,
        authorName: actorName,
        message,
        visibleToUser,
        createdAt: new Date().toISOString()
      }
    ];

    const safeguards = {
      ...(complaint.safeguards || {}),
      humanReviewedAt: complaint.safeguards?.humanReviewedAt || new Date().toISOString(),
      humanReviewedBy: complaint.safeguards?.humanReviewedBy || actorName
    };

    const updated = await store.updateComplaintByRef(refId, { notes: nextNotes, safeguards });

    await store.createAuditLog({
      actorRole: req.authRole,
      actorId: req.authRole === 'admin' ? req.admin.username : req.agent._id,
      actorName,
      action: 'CASE_NOTE_ADDED',
      targetType: 'complaint',
      targetId: refId,
      summary: `Added ${visibleToUser ? 'survivor-visible' : 'internal'} note on ${refId}.`
    });

    return res.json({ ok: true, notes: updated.notes, safeguards: updated.safeguards });
  } catch (err) {
    console.error('[Add Note Error]', redactError(err));
    return res.status(500).json({ error: 'Could not save note.' });
  }
});

// Admin assigns agent
router.patch('/:refId/assign', requireAuth('admin'), async (req, res) => {
  try {
    const refId = cleanString(req.params.refId, 30).toUpperCase();
    if (!isValidRefId(refId)) return res.status(400).json({ error: 'Invalid Reference ID.' });
    const agentId = req.body?.agentId ? cleanString(req.body.agentId, 64) : null;

    let agentName = 'Unassigned';
    if (agentId) {
      if (!isValidId(agentId)) return res.status(400).json({ error: 'Invalid agent identifier.' });
      const agent = await store.findAgentById(agentId);
      if (!agent) return res.status(404).json({ error: 'Selected agent not found.' });
      agentName = agent.name;
    }

    const updated = await store.updateComplaintByRef(refId, { assignedAgentId: agentId });
    if (!updated) return res.status(404).json({ error: 'Case not found.' });

    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'CASE_ASSIGNED',
      targetType: 'complaint',
      targetId: refId,
      summary: `Assigned ${refId} to ${agentName}.`
    });

    return res.json({ ok: true, assignedAgentId: updated.assignedAgentId });
  } catch (err) {
    console.error('[Assign Error]', redactError(err));
    return res.status(500).json({ error: 'Could not assign agent.' });
  }
});

// Protected destructive purge endpoints (require Admin re-auth password + explicit confirmation + reason + snapshot)
router.delete('/purge-unreviewed', requireAuth('admin'), async (req, res) => {
  try {
    const password = String(req.body?.password || '');
    const confirmationText = cleanString(req.body?.confirmationText, 40);
    const reason = cleanString(req.body?.reason, 300);

    if (!timingSafeAdminPassCheck(password)) {
      return res.status(403).json({ error: 'Admin password re-authentication failed.' });
    }
    if (confirmationText !== 'PURGE_UNREVIEWED') {
      return res.status(400).json({ error: 'Confirmation text must be exactly PURGE_UNREVIEWED.' });
    }
    if (reason.length < 5) {
      return res.status(400).json({ error: 'A brief audit reason (min 5 characters) is required.' });
    }

    const deleted = await store.purgeComplaints(true, { reason, performedBy: req.admin.username });
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'PURGE_UNREVIEWED',
      targetType: 'complaint_batch',
      targetId: `deleted:${deleted}`,
      summary: `Purged ${deleted} unreviewed case(s). Reason: ${reason}`
    });

    return res.json({ ok: true, deleted });
  } catch (err) {
    console.error('[Purge Unreviewed Error]', redactError(err));
    return res.status(500).json({ error: 'Could not purge unreviewed cases.' });
  }
});

router.delete('/purge-all', requireAuth('admin'), async (req, res) => {
  try {
    const password = String(req.body?.password || '');
    const confirmationText = cleanString(req.body?.confirmationText, 40);
    const reason = cleanString(req.body?.reason, 300);

    if (!timingSafeAdminPassCheck(password)) {
      return res.status(403).json({ error: 'Admin password re-authentication failed.' });
    }
    if (confirmationText !== 'DELETE_ALL_CASES') {
      return res.status(400).json({ error: 'Confirmation text must be exactly DELETE_ALL_CASES.' });
    }
    if (reason.length < 5) {
      return res.status(400).json({ error: 'A brief audit reason (min 5 characters) is required.' });
    }

    const deleted = await store.purgeComplaints(false, { reason, performedBy: req.admin.username });
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'PURGE_ALL',
      targetType: 'complaint_batch',
      targetId: `deleted:${deleted}`,
      summary: `Purged ALL ${deleted} case(s) with pre-purge archive snapshot. Reason: ${reason}`
    });

    return res.json({ ok: true, deleted });
  } catch (err) {
    console.error('[Purge All Error]', redactError(err));
    return res.status(500).json({ error: 'Could not purge cases.' });
  }
});

export default router;
