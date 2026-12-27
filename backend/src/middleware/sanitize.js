import crypto from 'node:crypto';

export function cleanString(val, maxLen = 2000) {
  if (val === undefined || val === null) return '';
  return String(val).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function safeHttpUrl(val) {
  const raw = cleanString(val, 500);
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

export function safeImageSrc(val, maxLen = 250000) {
  const raw = cleanString(val, maxLen);
  if (!raw) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return raw;
  }
  return safeHttpUrl(raw);
}

export function safeProofScreenshotDataUrl(val) {
  const raw = cleanString(val, 450000);
  if (!raw) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return raw;
  }
  return '';
}

export function hashPin(pin) {
  return crypto.createHash('sha256').update(String(pin)).digest('hex');
}

export function hashIdentifier(val) {
  if (!val) return null;
  return crypto.createHash('sha256').update(String(val)).digest('hex').slice(0, 16);
}

export function generateRefId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `CC-${suffix}`;
}

export function generateNumericCode(digits = 6) {
  let out = '';
  for (let i = 0; i < digits; i += 1) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
}

export function projectComplaintForStaff(c, { agentsMap, usersMap }) {
  const assigned = c.assignedAgentId ? agentsMap.get(String(c.assignedAgentId)) : null;
  const user = !c.anonymous && c.submittedByUserId ? usersMap.get(String(c.submittedByUserId)) : null;

  return {
    _id: c._id,
    refId: c.refId,
    anonymous: Boolean(c.anonymous),
    preferFemaleAgent: Boolean(c.preferFemaleAgent),
    assistanceMode: c.assistanceMode,
    isMinor: Boolean(c.isMinor),
    consentRecord: c.consentRecord || null,
    safeguards: c.safeguards || { requiresHumanReview: Boolean(c.isMinor), humanReviewedAt: null, humanReviewedBy: null },
    retention: c.retention || null,
    preferredLanguage: c.preferredLanguage || 'en',
    // When identity is hidden (anonymous), hide victim's name and account email, while keeping requested contact source accessible to assigned staff
    name: c.anonymous ? '' : c.name || '',
    victimCityState: c.anonymous ? '' : c.victimCityState || '',
    contactType: c.contactType || 'phone',
    contact: c.contact || '',
    contactVerificationStatus: c.contactVerificationStatus === 'verified' ? 'verified' : 'unverified',
    contactVerifiedBy: ['email', 'instagram'].includes(c.contactVerifiedBy) ? c.contactVerifiedBy : 'none',
    verifiedContactValue: c.verifiedContactValue || '',
    submittedByUserId: user ? { _id: user._id, email: user.email } : null,
    incidentType: c.incidentType,
    platform: c.platform,
    platformCategory: c.platformCategory || 'Instagram',
    platformOther: c.platformOther || '',
    incidentDate: c.incidentDate,
    urgency: c.urgency,
    description: c.description,
    evidence: c.evidence,
    proofScreenshots: c.proofScreenshots || [],
    suspectInfo: c.suspectInfo || {},
    stopNciiStatus: c.stopNciiStatus || 'not_needed',
    status: c.status,
    takedownChecklist: c.takedownChecklist || {},
    automation: c.automation || {},
    assignedAgentId: assigned ? { _id: assigned._id, name: assigned.name, role: assigned.role, gender: assigned.gender } : null,
    notes: c.notes || [],
    submittedAt: c.submittedAt,
    updatedAt: c.updatedAt
  };
}

export function projectComplaintForSurvivor(c, { agentsMap, includeAccountEmail = null }) {
  const assigned = c.assignedAgentId ? agentsMap.get(String(c.assignedAgentId)) : null;
  return {
    refId: c.refId,
    anonymous: Boolean(c.anonymous),
    preferFemaleAgent: Boolean(c.preferFemaleAgent),
    assistanceMode: c.assistanceMode,
    isMinor: Boolean(c.isMinor),
    safeguards: c.safeguards || null,
    consentRecord: c.consentRecord || null,
    preferredLanguage: c.preferredLanguage || 'en',
    name: c.anonymous ? '' : c.name || '',
    victimCityState: c.anonymous ? '' : c.victimCityState || '',
    contactType: c.contactType || 'phone',
    contact: c.contact || '',
    contactVerificationStatus: c.contactVerificationStatus === 'verified' ? 'verified' : 'unverified',
    contactVerifiedBy: ['email', 'instagram'].includes(c.contactVerifiedBy) ? c.contactVerifiedBy : 'none',
    verifiedContactValue: c.verifiedContactValue || '',
    accountEmail: includeAccountEmail,
    incidentType: c.incidentType,
    platform: c.platform,
    platformCategory: c.platformCategory || 'Instagram',
    platformOther: c.platformOther || '',
    incidentDate: c.incidentDate,
    urgency: c.urgency,
    description: c.description,
    evidence: c.evidence,
    proofScreenshotCount: Array.isArray(c.proofScreenshots) ? c.proofScreenshots.length : 0,
    proofFileNames: Array.isArray(c.proofScreenshots)
      ? c.proofScreenshots.map((p, idx) => cleanString(p?.label, 100) || `Screenshot ${idx + 1}`)
      : [],
    suspectInfo: c.suspectInfo || {},
    stopNciiStatus: c.stopNciiStatus || 'not_needed',
    status: c.status,
    takedownChecklist: c.takedownChecklist || {},
    automation: c.automation || {},
    assignedAgent: assigned ? { name: assigned.name, role: assigned.role, gender: assigned.gender } : null,
    notes: (c.notes || []).filter((n) => n.visibleToUser !== false),
    submittedAt: c.submittedAt,
    updatedAt: c.updatedAt
  };
}

export function formatIstDateTime(isoInput) {
  const dt = isoInput ? new Date(isoInput) : new Date();
  if (Number.isNaN(dt.getTime())) return 'Not provided';
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(dt);
  return `${formatted} IST`;
}

// Strict sanitized Complaint Acknowledgement Receipt (NEVER includes PIN, passwords, or internal notes)
export function buildComplaintReceipt(c, { agentsMap = new Map() } = {}) {
  const assigned = c.assignedAgentId ? agentsMap.get(String(c.assignedAgentId)) : null;
  const isAnon = Boolean(c.anonymous);
  const rawName = cleanString(c.name, 120);
  const rawContact = cleanString(c.contact, 160);
  const rawCityState = cleanString(c.victimCityState, 120);
  const contactVerifiedLabel =
    c.contactVerificationStatus === 'verified'
      ? `Verified (${c.contactVerifiedBy === 'instagram' ? 'Instagram' : 'Email'})`
      : 'Unverified';

  const suspectReal = cleanString(c.suspectInfo?.realName, 140);
  const suspectName =
    c.suspectInfo?.realNameUnknown || !suspectReal || /^i don'?t know$/i.test(suspectReal)
      ? 'Not provided'
      : suspectReal;
  const suspectIdentifier = cleanString(c.suspectInfo?.identifier || c.suspectInfo?.handle, 200);
  const suspectProfileUrl =
    safeHttpUrl(c.suspectInfo?.profileUrl) ||
    (/^https?:\/\//i.test(suspectIdentifier) ? safeHttpUrl(suspectIdentifier) : '');

  const proofFileNames = Array.isArray(c.proofScreenshots)
    ? c.proofScreenshots.map((p, idx) => cleanString(p?.label, 100) || `Screenshot ${idx + 1}`)
    : [];

  return {
    refId: c.refId,
    submittedAt: c.submittedAt,
    submittedAtIst: formatIstDateTime(c.submittedAt),
    status: c.status || 'Pending Review',
    victim: {
      anonymous: isAnon,
      name: isAnon ? 'Hidden' : rawName || 'Not provided',
      contact: isAnon
        ? 'Hidden'
        : rawContact
        ? `${String(c.contactType || 'contact').toUpperCase()}: ${rawContact}`
        : 'Not provided',
      contactVerified: contactVerifiedLabel,
      cityState: isAnon ? 'Hidden' : rawCityState || 'Not provided'
    },
    suspect: {
      name: suspectName,
      platform: cleanString(c.platform, 100) || 'Not provided',
      identifier: suspectIdentifier || 'Not provided',
      profileLink: suspectProfileUrl || 'Not provided'
    },
    incident: {
      date: cleanString(c.incidentDate, 40) || 'Not provided',
      type: cleanString(c.incidentType, 120) || 'Not provided',
      description: cleanString(c.description, 5000) || 'Not provided',
      proofFileNames
    },
    assignedAgent: assigned
      ? {
          name: cleanString(assigned.name, 120) || 'Support Agent',
          role: cleanString(assigned.role, 120) || 'Trained Support Agent'
        }
      : null,
    disclaimer: 'This is not an FIR or a government/police document.'
  };
}
