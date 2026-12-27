const BASE_URL = 'https://raksha.website';
const DEFAULT_IMAGE = `${BASE_URL}/og-card.png`;

const ROUTE_META = {
  '/': {
    title: 'R.A.K.S.H.A — Confidential Cyber Harassment & Sextortion Support (India)',
    description:
      'Report online blackmail, sextortion, leaked or morphed photos, stalking, and cyberbullying confidentially in English, Hindi, or Hinglish. Get StopNCII takedown & cybercrime.gov.in help.'
  },
  '/file': {
    title: 'File Confidential Cyber Harassment Complaint | R.A.K.S.H.A',
    description:
      'Share your cyber harassment or blackmail complaint confidentially without mandatory login. Upload chat/call screenshots and get agent support plus Cyber Crime Portal steps.'
  },
  '/takedown': {
    title: 'Remove Leaked or Morphed Photos (StopNCII & Take It Down) | R.A.K.S.H.A',
    description:
      'Step-by-step non-consensual intimate image removal using StopNCII.org, NCMEC Take It Down, and platform grievance notices for Instagram, WhatsApp, Facebook, Telegram & Google.'
  },
  '/track': {
    title: 'Track Case Status & Download Acknowledgement | R.A.K.S.H.A',
    description:
      'Privately track your complaint status, view agent updates, and download your official A4 PDF acknowledgement receipt using your Reference ID and 6-digit PIN.'
  },
  '/helplines': {
    title: 'Cyber Crime Helpline 1930, 112, 181 & 1098 (India) | R.A.K.S.H.A',
    description:
      'Verified 24x7 national cyber crime, women, childline, and police emergency helpline numbers and official Indian reporting portals.'
  },
  '/guides': {
    title: 'Cyber Safety Guides & Indian Cyber Law Rights | R.A.K.S.H.A',
    description:
      'Practical Hindi and English guides on stopping sextortion, removing leaked photos, recovering hacked Instagram/WhatsApp accounts, and filing complaints on cybercrime.gov.in.'
  },
  '/team': {
    title: 'Leadership & Support Team | R.A.K.S.H.A',
    description:
      'Meet the R.A.K.S.H.A leadership and trained cyber-safety support coordinators helping survivors across India.'
  },
  '/associates': {
    title: 'NGO Partners, Campus Allies & Infrastructure Sponsors | R.A.K.S.H.A',
    description:
      'Collaborate with R.A.K.S.H.A through campus awareness drives, NGO referral tie-ups, and ethical infrastructure sponsorships.'
  },
  '/support': {
    title: 'Share & Support R.A.K.S.H.A Awareness | R.A.K.S.H.A',
    description:
      'Share helpline QR posters across colleges and hostels or support server and survivor-aid operations.'
  },
  '/legal': {
    title: 'Privacy Policy, Safeguarding & Terms | R.A.K.S.H.A',
    description:
      'Read how R.A.K.S.H.A protects survivor privacy, prohibits storing intimate photos, safeguards minors, and guides safe cyber crime reporting in India.'
  }
};

function upsertMeta(selector, attrs, content) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyRouteSeo({ pathname = '/', title, description, language = 'en' } = {}) {
  const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const meta = ROUTE_META[cleanPath] || ROUTE_META['/'];
  const finalTitle = title || meta.title;
  const finalDesc = description || meta.description;
  const canonicalUrl = `${BASE_URL}${cleanPath === '/' ? '/' : cleanPath}`;

  document.title = finalTitle;
  document.documentElement.lang = language === 'hi' ? 'hi' : 'en';

  upsertMeta('meta[name="description"]', { name: 'description' }, finalDesc);
  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, finalTitle);
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, finalDesc);
  upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
  upsertMeta('meta[property="og:image"]', { property: 'og:image' }, DEFAULT_IMAGE);
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, finalTitle);
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, finalDesc);
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, DEFAULT_IMAGE);
  upsertLink('canonical', canonicalUrl);
}
