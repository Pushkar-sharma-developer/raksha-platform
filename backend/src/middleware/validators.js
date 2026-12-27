import { cleanString, safeHttpUrl, safeImageSrc, safeProofScreenshotDataUrl } from './sanitize.js';

export const VALID_STATUSES = ['Pending Review', 'Under Investigation', 'Filed with Portal', 'Resolved'];
export const VALID_LANGUAGES = ['en', 'hi', 'hinglish'];
export const VALID_TIERS = ['Partner', 'Bronze', 'Silver', 'Gold'];
export const VALID_CONTACT_TYPES = ['phone', 'whatsapp', 'email', 'instagram', 'telegram', 'other'];
export const VALID_PLATFORMS = ['Instagram', 'Facebook', 'WhatsApp', 'Phone Call', 'Other'];
export const VALID_GENDERS = ['female', 'male', 'unspecified'];
export const VALID_PROFILE_CONFIRMATIONS = ['', 'yes', 'no', 'not_sure'];

export function isValidRefId(refId) {
  return /^CC-[A-Z0-9]{6}$/.test(String(refId || '').trim().toUpperCase());
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim().toLowerCase());
}

export function isValidId(id) {
  return /^[a-f0-9]{24}$/i.test(String(id || '').trim());
}

export function validateComplaintInput(body = {}) {
  const incidentType = cleanString(body.incidentType, 120);
  const description = cleanString(body.description, 5000);
  const consentAccepted = body.consentAccepted === true;

  if (!incidentType) return { error: 'Incident category is required.' };
  if (!description || description.length < 10) {
    return { error: 'Please explain what happened (at least 10 characters).' };
  }
  if (!consentAccepted) return { error: 'Consent confirmation is required.' };

  // Contact source is ALWAYS required even if victim hides identity/name
  const contactType = VALID_CONTACT_TYPES.includes(body.contactType) ? body.contactType : 'phone';
  const contact = cleanString(body.contact, 160);
  if (!contact || contact.length < 3) {
    return { error: 'Please provide at least one valid contact source so our team can reach you quickly.' };
  }

  const anonymous = body.anonymous !== false;
  const preferFemaleAgent = Boolean(body.preferFemaleAgent);
  const assistanceMode =
    body.assistanceMode === 'guided_self_filing'
      ? 'guided_self_filing'
      : 'agent_assisted';
  const authorizationAccepted = Boolean(body.authorizationAccepted);
  if (assistanceMode === 'agent_assisted' && !authorizationAccepted) {
    return { error: 'Please confirm permission for our trained agents to assist with your case.' };
  }

  const platformCategory = VALID_PLATFORMS.includes(body.platformCategory) ? body.platformCategory : 'Instagram';
  const platformOther = cleanString(body.platformOther, 100);
  if (platformCategory === 'Other' && !platformOther) {
    return { error: 'Please specify the platform name.' };
  }
  const platform = platformCategory === 'Other' ? platformOther : platformCategory;

  const suspectIdentifier = cleanString(body.suspectInfo?.identifier || body.suspectInfo?.handle || body.suspectInfo?.profileUrl, 300);
  if (!suspectIdentifier || suspectIdentifier.length < 2) {
    return { error: 'Please enter the suspect ID, username, phone number, or profile link for that platform.' };
  }

  const realNameUnknown = Boolean(body.suspectInfo?.realNameUnknown);
  const realNameRaw = cleanString(body.suspectInfo?.realName, 140);
  const realName = realNameUnknown ? "I don't know" : realNameRaw;
  if (!realNameUnknown && !realName) {
    return { error: 'Please enter the suspect real name or select "I don\'t know".' };
  }

  const rawProofs = Array.isArray(body.proofScreenshots) ? body.proofScreenshots : [];
  const proofScreenshots = [];
  for (const item of rawProofs.slice(0, 4)) {
    const dataUrl = safeProofScreenshotDataUrl(item?.dataUrl || item);
    if (dataUrl) {
      proofScreenshots.push({
        dataUrl,
        label: cleanString(item?.label || 'Chat / Call / Profile screenshot', 100)
      });
    }
  }
  if (proofScreenshots.length < 1) {
    return { error: 'Please upload at least one screenshot of the chat, call log, or suspect profile as proof.' };
  }

  const preferredLanguage = VALID_LANGUAGES.includes(body.preferredLanguage) ? body.preferredLanguage : 'en';
  const urgency = ['Ongoing / Urgent', 'Recent', 'Past incident'].includes(body.urgency)
    ? body.urgency
    : 'Recent';

  const suspectProfileUrlRaw = cleanString(body.suspectInfo?.profileUrl, 500);
  const inferredUrl =
    !suspectProfileUrlRaw && /^https?:\/\//i.test(suspectIdentifier) ? safeHttpUrl(suspectIdentifier) : '';
  const suspectProfileUrl = suspectProfileUrlRaw ? safeHttpUrl(suspectProfileUrlRaw) : inferredUrl;
  if (suspectProfileUrlRaw && !suspectProfileUrl) {
    return { error: 'Suspect profile link must start with http:// or https://.' };
  }

  return {
    value: {
      anonymous,
      preferFemaleAgent,
      assistanceMode,
      isMinor: Boolean(body.isMinor),
      consentAccepted: true,
      authorizationAccepted,
      preferredLanguage,
      name: anonymous ? '' : cleanString(body.name, 120),
      victimCityState: anonymous ? '' : cleanString(body.victimCityState, 120),
      contactType,
      contact,
      incidentType,
      platform,
      platformCategory,
      platformOther,
      incidentDate: cleanString(body.incidentDate, 40),
      urgency,
      description,
      evidence: cleanString(body.evidence, 3000),
      proofScreenshots,
      suspectInfo: {
        identifier: suspectIdentifier,
        handle: cleanString(body.suspectInfo?.handle || suspectIdentifier, 200),
        profileUrl: suspectProfileUrl,
        phoneOrUpi: cleanString(body.suspectInfo?.phoneOrUpi, 120),
        demandAmount: cleanString(body.suspectInfo?.demandAmount, 80),
        realName,
        realNameUnknown,
        otherDetails: cleanString(body.suspectInfo?.otherDetails, 1200),
        accountDeletedOrBlocked: Boolean(body.suspectInfo?.accountDeletedOrBlocked),
        profileConfirmed: VALID_PROFILE_CONFIRMATIONS.includes(body.suspectInfo?.profileConfirmed)
          ? body.suspectInfo.profileConfirmed
          : ''
      }
    }
  };
}

export function validateAssociateInput(body = {}, isPatch = false) {
  const out = {};
  if (!isPatch || body.name !== undefined) {
    const name = cleanString(body.name, 120);
    if (!name) return { error: 'Associate name is required.' };
    out.name = name;
  }
  if (!isPatch || body.websiteUrl !== undefined) {
    const raw = cleanString(body.websiteUrl, 500);
    if (raw && !safeHttpUrl(raw)) return { error: 'Website URL must be valid http(s).' };
    out.websiteUrl = raw ? safeHttpUrl(raw) : '';
  }
  if (!isPatch || body.logoUrl !== undefined) {
    const raw = cleanString(body.logoUrl, 250000);
    if (raw && !safeImageSrc(raw)) return { error: 'Logo must be a valid image URL or base64 PNG/JPEG/WebP.' };
    out.logoUrl = raw ? safeImageSrc(raw) : '';
  }
  if (!isPatch || body.tier !== undefined) {
    out.tier = VALID_TIERS.includes(body.tier) ? body.tier : 'Partner';
  }
  if (!isPatch || body.description !== undefined) {
    out.description = cleanString(body.description, 300);
  }
  return { value: out };
}

export function validateAgentInput(body = {}, isPatch = false) {
  const out = {};
  if (!isPatch || body.name !== undefined) {
    const name = cleanString(body.name, 100);
    if (!name) return { error: 'Name is required.' };
    out.name = name;
  }
  if (!isPatch || body.role !== undefined) out.role = cleanString(body.role || 'Support Agent', 100);
  if (!isPatch || body.gender !== undefined) {
    out.gender = VALID_GENDERS.includes(body.gender) ? body.gender : 'unspecified';
  }
  if (!isPatch || body.bio !== undefined) out.bio = cleanString(body.bio, 1200);
  if (!isPatch || body.specialty !== undefined) out.specialty = cleanString(body.specialty, 160);
  if (!isPatch || body.isLeadership !== undefined) out.isLeadership = Boolean(body.isLeadership);
  if (isPatch && body.active !== undefined) out.active = Boolean(body.active);
  if (!isPatch || body.photoUrl !== undefined) {
    const raw = cleanString(body.photoUrl, 250000);
    if (raw && !safeImageSrc(raw)) return { error: 'Photo must be a valid http(s) URL or PNG/JPEG/WebP base64 image.' };
    out.photoUrl = raw ? safeImageSrc(raw) : '';
  }
  if (!isPatch || body.languages !== undefined) {
    out.languages = Array.isArray(body.languages)
      ? body.languages.map((l) => cleanString(l, 40)).filter(Boolean).slice(0, 8)
      : ['English', 'Hindi'];
  }
  if (body.username !== undefined) {
    const u = cleanString(body.username, 60).toLowerCase();
    if (u && !/^[a-z0-9._-]{3,40}$/.test(u)) {
      return { error: 'Username must be 3–40 characters (letters, numbers, dot, underscore, hyphen).' };
    }
    out.username = u || null;
  }
  if (body.password !== undefined && body.password !== '') {
    const pw = String(body.password);
    if (pw.length < 8 || pw.length > 128) {
      return { error: 'Password must be 8–128 characters.' };
    }
    out.password = pw;
  }
  return { value: out };
}
