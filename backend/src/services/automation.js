const PLATFORM_TAKEDOWN_DIRECTORY = {
  instagram: {
    name: 'Instagram',
    reportUrl: 'https://help.instagram.com/contact/723586364339719',
    guideTip: 'Use "Report > Nudity or sexual activity / Harassment or bullying / Impersonation" directly on the post & profile, AND generate a StopNCII.org hash immediately if intimate images are involved.'
  },
  facebook: {
    name: 'Facebook',
    reportUrl: 'https://www.facebook.com/help/contact/144059062408922',
    guideTip: 'Report under "Non-consensual intimate images" or "Harassment" and enable StopNCII.org hashing.'
  },
  whatsapp: {
    name: 'WhatsApp',
    reportUrl: 'https://www.whatsapp.com/contact/',
    guideTip: 'Do NOT delete the chat before taking full screenshots showing the phone number. Tap Contact Info > Report & Block, and email grievance_officer_wa@support.whatsapp.com for India Grievance Officer escalation.'
  },
  telegram: {
    name: 'Telegram',
    reportUrl: 'https://telegram.org/faq#q-there-is-illegal-content-on-telegram-how-do-i-take-it-down',
    guideTip: 'Email abuse@telegram.org and dmca@telegram.org with exact t.me message/channel links and screenshots of threats.'
  },
  x: {
    name: 'X (Twitter)',
    reportUrl: 'https://help.twitter.com/en/forms/safety-and-sensitive-content/private-information',
    guideTip: 'File under "Non-consensual nudity / Private information" with exact tweet & account URLs.'
  },
  youtube: {
    name: 'YouTube',
    reportUrl: 'https://support.google.com/youtube/answer/2802268',
    guideTip: 'Use Privacy Complaint or Harassment / Non-consensual sexual content removal form.'
  },
  google: {
    name: 'Google Search',
    reportUrl: 'https://support.google.com/websearch/troubleshooter/9685456',
    guideTip: 'Request removal of non-consensual explicit imagery or personal doxxing URLs from Google Search results.'
  },
  snapchat: {
    name: 'Snapchat',
    reportUrl: 'https://help.snapchat.com/hc/en-us/requests/new',
    guideTip: 'Report in-app immediately and submit Safety / Non-consensual image abuse ticket with username.'
  }
};

function detectPlatforms(platformText = '') {
  const lower = String(platformText).toLowerCase();
  const matched = [];
  for (const [key, meta] of Object.entries(PLATFORM_TAKEDOWN_DIRECTORY)) {
    if (lower.includes(key) || (key === 'x' && (lower.includes('twitter') || /\bx\b/.test(lower)))) {
      matched.push({ key, ...meta });
    }
  }
  if (matched.length === 0) {
    matched.push({
      key: 'generic',
      name: platformText || 'Online Platform',
      reportUrl: 'https://cybercrime.gov.in',
      guideTip: 'Use the platform in-app Abuse/Safety form AND submit India Grievance Officer escalation under IT Rules 2021 (24-hour removal requirement for non-consensual intimate images).'
    });
  }
  return matched;
}

export function buildTakedownDraft({ platformName, incidentType, profileUrl, targetUrl, description, suspectHandle }) {
  const isImageAbuse = /morph|leak|nude|intimate|sextort|blackmail/i.test(incidentType);
  return {
    platform: platformName,
    subject: isImageAbuse
      ? `URGENT: Non-Consensual Intimate / Morphed Image & Extortion Removal Request (India IT Rules 2021)`
      : `URGENT: Cyber Harassment, Impersonation & Abuse Takedown Request`,
    body: [
      `To the Trust & Safety / India Grievance Officer Team (${platformName}),`,
      '',
      `I am reporting severe online ${incidentType || 'harassment'} occurring on ${platformName}.`,
      suspectHandle ? `Offending Account / Identifier: ${suspectHandle}` : null,
      profileUrl ? `Offending Profile URL: ${profileUrl}` : null,
      targetUrl ? `Direct Content / Post URL: ${targetUrl}` : null,
      '',
      `Summary of Abuse:`,
      description || 'The reported account is publishing or threatening to distribute non-consensual, morphed, or harassing content.',
      '',
      isImageAbuse
        ? `Notice under Indian IT (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 (Rule 3(2)(b)): Content depicting non-consensual or morphed intimate imagery is required to be disabled within 24 hours of complaint receipt.`
        : `This activity violates platform safety policies and constitutes an offence under Indian cyber laws (IT Act & BNS).`,
      '',
      `Requested Action:`,
      `1. Immediately remove the offending content and suspend the offending account.`,
      `2. Preserve subscriber/IP logs for upcoming law enforcement inquiry via National Cyber Crime Reporting Portal (cybercrime.gov.in).`,
      '',
      `Submitted with guidance from R.A.K.S.H.A Support.`
    ]
      .filter((line) => line !== null)
      .join('\n')
  };
}

export function analyzeAndAutomateComplaint(payload) {
  const incident = payload.incidentType || 'Online harassment';
  const urgency = payload.urgency || 'Recent';
  const isMinor = Boolean(payload.isMinor);
  const demandAmount = payload.suspectInfo?.demandAmount || '';
  const hasFinancialDemand = Boolean(demandAmount) || /\b(money|rs|inr|₹|upi|pay|rupees|paise|paisa)\b/i.test(payload.description || '');
  const isImageOrSextortion = /morph|leak|sextort|blackmail/i.test(incident);
  const isWomenOrChildCategory =
    isMinor ||
    /cyberbullying|harassment|stalking|impersonation|blackmail|sextortion|morph|leak/i.test(incident);

  let riskScore = 35;
  if (/blackmail|sextort/i.test(incident)) riskScore += 35;
  else if (/morph|leak/i.test(incident)) riskScore += 30;
  else if (/stalking|impersonation/i.test(incident)) riskScore += 20;
  if (isMinor) riskScore += 35;
  if (urgency === 'Ongoing / Urgent') riskScore += 20;
  if (hasFinancialDemand) riskScore += 10;
  riskScore = Math.min(100, riskScore);

  const priorityLevel = riskScore >= 75 ? 'Critical' : riskScore >= 50 ? 'High' : 'Standard';

  const recommendedTrack = isWomenOrChildCategory
    ? 'Report Women/Child Related Crime (Anonymous Filing Available on cybercrime.gov.in — No Login Required)'
    : 'Report Other Cyber Crime (Email / Portal Verification on cybercrime.gov.in)';

  const applicableLaws = [];
  if (isImageOrSextortion) {
    applicableLaws.push('IT Act Section 66E (Violation of privacy / capturing or publishing private images without consent)');
    applicableLaws.push('IT Act Section 67 / 67A (Publishing or transmitting obscene / sexually explicit material electronically)');
    applicableLaws.push('BNS Section 308 / Section 77 (Extortion / Voyeurism)');
  }
  if (/stalking|harassment|cyberbullying|impersonation/i.test(incident)) {
    applicableLaws.push('BNS Section 78 (Stalking including online monitoring/contacting despite disinterest)');
    applicableLaws.push('IT Act Section 66C / 66D (Identity theft & cheating by personation using fake profiles)');
  }
  if (isMinor) {
    applicableLaws.push('POCSO Act (Strict protection for minors under 18 — call Childline 1098 & file under Women/Child track immediately)');
  }
  if (applicableLaws.length === 0) {
    applicableLaws.push('Information Technology Act, 2000 & Bharatiya Nyaya Sanhita (BNS) relevant cyber harassment provisions');
  }

  const matchedPlatforms = detectPlatforms(payload.platform);
  const takedownDrafts = matchedPlatforms.map((p) => ({
    ...p,
    draft: buildTakedownDraft({
      platformName: p.name,
      incidentType: incident,
      profileUrl: payload.suspectInfo?.profileUrl,
      targetUrl: '',
      description: payload.description,
      suspectHandle: payload.suspectInfo?.identifier || payload.suspectInfo?.handle
    })
  }));

  const portalPacket = {
    portalUrl: 'https://cybercrime.gov.in',
    recommendedTrack,
    anonymousPortalOption: isWomenOrChildCategory,
    part1IncidentDetails: [
      `Category: ${incident}`,
      `Platform / Medium: ${payload.platform || 'Not specified'}`,
      `Approximate Date: ${payload.incidentDate || 'Ongoing / Not specified'}`,
      `Urgency: ${urgency}${isMinor ? ' (MINOR INVOLVED — PRIORITY)' : ''}`,
      '',
      `Incident Summary:`,
      payload.description
    ].join('\n'),
    part2SuspectDetails: [
      `Suspect Platform Identifier: ${payload.suspectInfo?.identifier || 'Not provided'}`,
      `Suspect Real Name: ${payload.suspectInfo?.realName || "I don't know"}`,
      payload.suspectInfo?.otherDetails ? `Other Details: ${payload.suspectInfo.otherDetails}` : null,
      payload.suspectInfo?.accountDeletedOrBlocked ? 'Note: Suspect deleted their account or blocked victim (old proof screenshots preserved).' : null,
      payload.suspectInfo?.profileUrl ? `Profile Link: ${payload.suspectInfo.profileUrl}` : null,
      payload.suspectInfo?.phoneOrUpi ? `Suspect Phone / UPI: ${payload.suspectInfo.phoneOrUpi}` : null,
      demandAmount ? `Extortion / Demand Amount: ${demandAmount}` : null
    ]
      .filter(Boolean)
      .join('\n'),
    part3ComplainantNote: payload.anonymous
      ? 'You hid your name on R.A.K.S.H.A. On cybercrime.gov.in, choose "Report Women/Child Related Crime" > "Report Anonymously" so you do not have to enter your name publicly.'
      : 'Enter your preferred contact details on cybercrime.gov.in if you want direct official updates.',
    part4EvidenceChecklist: [
      'Attached proof screenshots (chat, call log, or suspect profile) are stored safely for your assigned trained agent.',
      isImageOrSextortion
        ? 'CRITICAL: Do NOT upload raw intimate/nude photos to third-party sites. Use https://stopncii.org on your phone to create a local safety hash first.'
        : 'Keep original screenshots and URLs safe without altering files.',
      hasFinancialDemand ? 'Call 1930 immediately if you paid any money to freeze the receiver account within 24 hours.' : null
    ].filter(Boolean),
    applicableLaws,
    emergencyNumbers: [
      { label: 'National Cyber Crime Helpline', number: '1930' },
      { label: 'Emergency Police / Immediate Threat', number: '112' },
      { label: 'Women Helpline (24x7)', number: '181' },
      ...(isMinor ? [{ label: 'Childline India (Under 18)', number: '1098' }] : [])
    ]
  };

  return {
    riskScore,
    priorityLevel,
    recommendedTrack,
    portalPacket,
    takedownDrafts,
    assignedReason: ''
  };
}

export function pickAutoAssignedAgent(agents, complaints, { preferFemaleAgent = false } = {}) {
  const activeAgents = agents.filter((a) => a.active !== false && !a.isLeadership && a.username);
  if (activeAgents.length === 0) return { agent: null, reason: '' };

  let pool = activeAgents;
  if (preferFemaleAgent) {
    const femaleAgents = activeAgents.filter((a) => a.gender === 'female');
    if (femaleAgents.length === 0) {
      return {
        agent: null,
        reason: 'Female agent specifically requested — queued for female agent assignment.'
      };
    }
    pool = femaleAgents;
  }

  const openLoad = new Map(pool.map((a) => [a._id, 0]));
  for (const c of complaints) {
    if (c.assignedAgentId && c.status !== 'Resolved' && openLoad.has(String(c.assignedAgentId))) {
      openLoad.set(String(c.assignedAgentId), openLoad.get(String(c.assignedAgentId)) + 1);
    }
  }

  pool.sort((a, b) => (openLoad.get(a._id) || 0) - (openLoad.get(b._id) || 0));
  const chosen = pool[0];
  return {
    agent: chosen,
    reason: preferFemaleAgent
      ? `Auto-assigned to female agent ${chosen.name} as requested.`
      : `Auto-assigned to ${chosen.name} (balanced caseload).`
  };
}
