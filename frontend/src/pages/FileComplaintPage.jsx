import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Copy, Download, ExternalLink, Lock, PhoneCall, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';
import SuspectProfilePreview from '../components/SuspectProfilePreview';
import ComplaintReceipt from '../components/ComplaintReceipt';

const INCIDENT_TYPES = [
  { value: 'Blackmail / sextortion', hi: 'ब्लैकमेल / सेक्सटॉर्शन' },
  { value: 'Morphed or leaked images', hi: 'मॉर्फ्ड या लीक की गई फ़ोटो/वीडियो' },
  { value: 'Online harassment', hi: 'ऑनलाइन उत्पीड़न' },
  { value: 'Stalking', hi: 'ऑनलाइन पीछा करना (स्टॉकिंग)' },
  { value: 'Cyberbullying', hi: 'साइबर बुलिंग' },
  { value: 'Impersonation / fake profile', hi: 'नकली प्रोफ़ाइल / नाम का दुरुपयोग' },
  { value: 'Account hacked / fraud', hi: 'अकाउंट हैक या धोखाधड़ी' },
  { value: 'Other', hi: 'अन्य' }
];

const CONTACT_TYPES = [
  { value: 'phone', en: 'Phone Call', hi: 'फ़ोन कॉल' },
  { value: 'whatsapp', en: 'WhatsApp', hi: 'व्हाट्सऐप (WhatsApp)' },
  { value: 'email', en: 'Email', hi: 'ईमेल' },
  { value: 'instagram', en: 'Instagram ID', hi: 'इंस्टाग्राम ID' },
  { value: 'telegram', en: 'Telegram', hi: 'टेलीग्राम' },
  { value: 'other', en: 'Other', hi: 'अन्य' }
];

const PLATFORM_CHOICES = [
  { value: 'Instagram', hi: 'Instagram' },
  { value: 'Facebook', hi: 'Facebook' },
  { value: 'WhatsApp', hi: 'WhatsApp' },
  { value: 'Phone Call', hi: 'फ़ोन कॉल (Phone Call)' },
  { value: 'Other', hi: 'अन्य (Other)' }
];

const URGENCY_CHOICES = [
  { value: 'Ongoing / Urgent', hi: 'अभी जारी / अत्यावश्यक' },
  { value: 'Recent', hi: 'हाल ही की घटना' },
  { value: 'Past incident', hi: 'पुरानी घटना' }
];

function compressScreenshotToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1100;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export default function FileComplaintPage({ user }) {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).complaint;
  const isHindi = language === 'hi';
  const [searchParams] = useSearchParams();

  const [anonymous, setAnonymous] = useState(true);
  const [preferFemaleAgent, setPreferFemaleAgent] = useState(false);
  const [assistanceMode, setAssistanceMode] = useState('agent_assisted');
  const [isMinor, setIsMinor] = useState(false);
  const [name, setName] = useState('');
  const [victimCityState, setVictimCityState] = useState('');
  const [contactType, setContactType] = useState('whatsapp');
  const [contact, setContact] = useState('');
  const [incidentType, setIncidentType] = useState(() => searchParams.get('type') || '');
  const [platformCategory, setPlatformCategory] = useState('Instagram');
  const [platformOther, setPlatformOther] = useState('');
  const [suspectIdentifier, setSuspectIdentifier] = useState('');
  const [suspectProfileUrl, setSuspectProfileUrl] = useState('');
  const [suspectRealName, setSuspectRealName] = useState('');
  const [realNameUnknown, setRealNameUnknown] = useState(false);
  const [suspectOtherDetails, setSuspectOtherDetails] = useState('');
  const [accountDeletedOrBlocked, setAccountDeletedOrBlocked] = useState(false);
  const [profileConfirmed, setProfileConfirmed] = useState('');
  const [incidentDate, setIncidentDate] = useState('');
  const [urgency, setUrgency] = useState('Ongoing / Urgent');
  const [description, setDescription] = useState('');
  const [proofScreenshots, setProofScreenshots] = useState([]);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [authorizationAccepted, setAuthorizationAccepted] = useState(false);

  // Free contact verification (Email or Instagram only — zero SMS OTP, zero paid services)
  const [showVerifyPanel, setShowVerifyPanel] = useState(false);
  const [verifyMethodTab, setVerifyMethodTab] = useState('email');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyChallengeToken, setVerifyChallengeToken] = useState('');
  const [verifyOtp, setVerifyOtp] = useState('');
  const [verifyDevOtpHint, setVerifyDevOtpHint] = useState('');
  const [verifyInstaHandle, setVerifyInstaHandle] = useState('');
  const [verifyStatusMsg, setVerifyStatusMsg] = useState('');
  const [verifyErrorMsg, setVerifyErrorMsg] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [contactVerification, setContactVerification] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState('');

  const isIntimateCase = /morph|leak|sextort|blackmail/i.test(incidentType);

  async function handleSendEmailCode() {
    setVerifyErrorMsg('');
    setVerifyStatusMsg('');
    const targetEmail = (verifyEmail || (contactType === 'email' ? contact : '')).trim();
    if (!targetEmail) {
      setVerifyErrorMsg(isHindi ? 'कृपया सही ईमेल पता दर्ज करें।' : 'Enter a valid email address first.');
      return;
    }
    setVerifyLoading(true);
    try {
      const res = await apiRequest('/api/complaints/verify-contact/email/start', {
        method: 'POST',
        body: { email: targetEmail }
      });
      setVerifyEmail(targetEmail);
      setVerifyChallengeToken(res.challengeToken);
      setVerifyDevOtpHint(res.devOtp ? `Dev code: ${res.devOtp}` : '');
      setVerifyStatusMsg(isHindi ? '4-अंकों का सत्यापन कोड ईमेल पर भेजा गया।' : '4-digit verification code sent to your email.');
    } catch (err) {
      setVerifyErrorMsg(err.message);
    } finally {
      setVerifyLoading(false);
    }
  }

  async function handleConfirmEmailCode() {
    setVerifyErrorMsg('');
    if (!verifyChallengeToken || !verifyOtp.trim()) {
      setVerifyErrorMsg(isHindi ? 'कृपया 4-अंकों का ईमेल कोड दर्ज करें।' : 'Enter the 4-digit email verification code.');
      return;
    }
    setVerifyLoading(true);
    try {
      const res = await apiRequest('/api/complaints/verify-contact/email/confirm', {
        method: 'POST',
        body: { email: verifyEmail.trim(), otp: verifyOtp.trim(), challengeToken: verifyChallengeToken }
      });
      setContactVerification(res);
      setVerifyStatusMsg(isHindi ? `ईमेल से सत्यापित (${res.target})` : `Verified via Email (${res.target})`);
      setVerifyErrorMsg('');
    } catch (err) {
      setVerifyErrorMsg(err.message);
    } finally {
      setVerifyLoading(false);
    }
  }

  async function handleConfirmInstagram() {
    setVerifyErrorMsg('');
    const handle = (verifyInstaHandle || (contactType === 'instagram' ? contact : '')).trim();
    if (!handle) {
      setVerifyErrorMsg(isHindi ? 'कृपया अपना Instagram यूज़रनेम दर्ज करें।' : 'Enter your Instagram username first.');
      return;
    }
    setVerifyLoading(true);
    try {
      const res = await apiRequest('/api/complaints/verify-contact/instagram/confirm', {
        method: 'POST',
        body: { instagramHandle: handle }
      });
      setVerifyInstaHandle(res.target);
      setContactVerification(res);
      setVerifyStatusMsg(isHindi ? `Instagram से सत्यापित (${res.target})` : `Verified via Instagram (${res.target})`);
    } catch (err) {
      setVerifyErrorMsg(err.message);
    } finally {
      setVerifyLoading(false);
    }
  }

  function copyValue(key, text) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    });
  }

  async function handleProofFiles(e) {
    setError('');
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 4 - proofScreenshots.length);
    const picked = files.slice(0, remainingSlots);
    const added = [];

    for (const file of picked) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError(
          isHindi
            ? 'कृपया केवल JPEG, PNG या WebP स्क्रीनशॉट अपलोड करें।'
            : 'Please upload JPEG, PNG, or WebP screenshots only.'
        );
        continue;
      }
      try {
        const dataUrl = await compressScreenshotToDataUrl(file);
        added.push({ dataUrl, label: file.name.slice(0, 60) });
      } catch {
        setError(isHindi ? 'इमेज प्रोसेस नहीं हो सकी।' : 'Could not read one of the selected images.');
      }
    }

    if (added.length > 0) {
      setProofScreenshots((prev) => [...prev, ...added].slice(0, 4));
    }
    e.target.value = '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!contact.trim() || contact.trim().length < 3) {
      setError(
        isHindi
          ? 'कृपया कम से कम एक संपर्क माध्यम (फ़ोन/व्हाट्सऐप/ईमेल/ID) जरूर दें।'
          : 'Please give us at least one valid contact source so our trained agents can reach you.'
      );
      return;
    }
    if (!incidentType || !description.trim() || description.trim().length < 10) {
      setError(
        isHindi
          ? 'कृपया घटना की श्रेणी चुनें और विस्तार से बताएं कि क्या हुआ।'
          : 'Please select an incident category and explain what happened (at least 10 characters).'
      );
      return;
    }
    if (platformCategory === 'Other' && !platformOther.trim()) {
      setError(isHindi ? 'कृपया प्लेटफॉर्म का नाम लिखें।' : 'Please specify the platform name.');
      return;
    }
    if (!suspectIdentifier.trim()) {
      setError(
        isHindi
          ? 'कृपया उस प्लेटफॉर्म पर संदिग्ध की ID, नंबर या प्रोफ़ाइल लिंक लिखें।'
          : 'Please enter the suspect ID, username, phone number, or profile link for that platform.'
      );
      return;
    }
    if (!realNameUnknown && !suspectRealName.trim()) {
      setError(
        isHindi
          ? 'कृपया संदिग्ध का असली नाम लिखें या "मुझे नहीं पता" चुनें।'
          : 'Please enter the suspect real name or select "I don\'t know".'
      );
      return;
    }
    if (proofScreenshots.length < 1) {
      setError(
        isHindi
          ? 'सबूत के रूप में चैट, कॉल लॉग या प्रोफ़ाइल का कम से कम 1 स्क्रीनशॉट अपलोड करें।'
          : 'Please upload at least one screenshot of the chat, call log, or suspect profile as proof.'
      );
      return;
    }
    if (assistanceMode === 'agent_assisted' && !authorizationAccepted) {
      setError(
        isHindi
          ? 'कृपया हमारे प्रशिक्षित एजेंट्स द्वारा सहायता की अनुमति बॉक्स चुनें।'
          : 'Please confirm permission for our trained agents to review and assist with your case.'
      );
      return;
    }
    if (!consentAccepted) {
      setError(isHindi ? 'कृपया सहमति चेकबॉक्स चुनें।' : 'Please confirm the safety consent checkbox.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/api/complaints', {
        method: 'POST',
        body: {
          anonymous,
          preferFemaleAgent,
          assistanceMode,
          isMinor,
          preferredLanguage: language,
          consentAccepted: true,
          authorizationAccepted,
          name: anonymous ? '' : name.trim(),
          victimCityState: anonymous ? '' : victimCityState.trim(),
          contactType,
          contact: contact.trim(),
          contactVerificationToken: contactVerification?.verificationToken || '',
          incidentType,
          platformCategory,
          platformOther: platformOther.trim(),
          incidentDate,
          urgency,
          description: description.trim(),
          proofScreenshots,
          suspectInfo: {
            identifier: suspectIdentifier.trim(),
            handle: suspectIdentifier.trim(),
            profileUrl: suspectProfileUrl.trim(),
            realName: realNameUnknown ? "I don't know" : suspectRealName.trim(),
            realNameUnknown,
            otherDetails: suspectOtherDetails.trim(),
            accountDeletedOrBlocked,
            profileConfirmed
          }
        }
      });
      setResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    const packet = result.automation?.portalPacket || {};
    const drafts = result.automation?.takedownDrafts || [];

    return (
      <div className="page-container">
        <section className="section" style={{ maxWidth: 880, margin: '0 auto' }}>
          <div className="card" style={{ textAlign: 'center', marginBottom: 22 }}>
            <CheckCircle2 size={48} color="#0E7C7B" style={{ margin: '0 auto 10px' }} />
            <h1 style={{ margin: '0 0 6px', color: 'var(--navy)' }}>{c.confirmTitle}</h1>
            <p style={{ color: 'var(--text-muted)', margin: '0 0 18px' }}>{c.confirmSub}</p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
              <div style={{ background: 'var(--navy)', color: '#fff', padding: '12px 22px', borderRadius: 10 }}>
                <div style={{ fontSize: 11, color: '#9FB4CE', textTransform: 'uppercase' }}>Reference ID</div>
                <div className="mono" style={{ fontSize: 21, fontWeight: 700, letterSpacing: '0.06em' }}>
                  {result.refId}
                </div>
              </div>
              <div style={{ background: 'var(--teal-tint)', color: 'var(--teal-dark)', padding: '12px 22px', borderRadius: 10, border: '1px solid #B7DEDB' }}>
                <div style={{ fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Secret Tracking PIN</div>
                <div className="mono" style={{ fontSize: 21, fontWeight: 700, letterSpacing: '0.1em' }}>
                  {result.trackingPin}
                </div>
              </div>
              <div style={{ background: result.contactVerificationStatus === 'verified' ? '#E1F0EF' : '#FFF8E6', color: result.contactVerificationStatus === 'verified' ? '#0A5C5B' : '#8A6100', padding: '12px 18px', borderRadius: 10, border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Contact Verification</div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>
                  {result.contactVerificationStatus === 'verified'
                    ? `Verified via ${result.contactVerifiedBy === 'instagram' ? 'Instagram' : 'Email'}`
                    : 'Unverified'}
                </div>
              </div>
            </div>

            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 14px' }}>
              {isHindi
                ? 'यह 6-अंकों का PIN अलग से सुरक्षित रखें — सुरक्षा के लिए यह नीचे दी गई डाउनलोड पावती में नहीं छापा जाता।'
                : 'Save your 6-digit Tracking PIN privately above — for your security, it is never printed on your acknowledgement receipt.'}
            </p>

            <div className="disclaimer-banner" style={{ textAlign: 'left', marginBottom: 14, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ flex: '1 1 260px' }}>
                <strong>
                  {isHindi
                    ? 'हमारे एजेंट को सूचना भेज दी गई है और जवाब देने में थोड़ा समय लग सकता है।'
                    : 'Our agent team has been notified and may take some time to review and respond.'}
                </strong>
                <div style={{ fontSize: 12, marginTop: 3 }}>
                  {result.hasVerifiedEmail
                    ? isHindi
                      ? 'सत्यापित ईमेल पर आपकी पावती भेजी जा रही है। नीचे से PDF भी डाउनलोड कर सकते हैं।'
                      : 'A copy of your acknowledgement receipt is also being emailed to your verified email address.'
                    : isHindi
                    ? 'कोई सत्यापित ईमेल लिंक नहीं है — कृपया नीचे से अपनी पावती देखें और PDF डाउनलोड करें।'
                    : 'No verified email is linked — your acknowledgement receipt is ready below with a Download PDF button.'}
                </div>
              </div>
              <a href="tel:1930" className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>
                <PhoneCall size={14} /> {isHindi ? '1930 हेल्पलाइन' : 'Helpline 1930'}
              </a>
            </div>

            {result.automation?.assignedReason && (
              <div className="safety-banner" style={{ textAlign: 'left', marginBottom: 16 }}>
                <strong>Agent Assignment:</strong> {result.automation.assignedReason}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => copyValue('receipt', `Ref ID: ${result.refId}\nTracking PIN: ${result.trackingPin}`)}
              >
                <Copy size={15} /> {copied === 'receipt' ? 'Copied Ref + PIN!' : 'Copy Ref ID + PIN'}
              </button>
              <a className="btn btn-outline" href="#acknowledgement-receipt">
                <Download size={15} /> {isHindi ? 'पावती / PDF देखें' : 'View Receipt / PDF'}
              </a>
              <Link className="btn btn-gold" to={`/track?ref=${encodeURIComponent(result.refId)}`}>
                {isHindi ? 'केस ट्रैक करें →' : 'Open Case Tracker →'}
              </Link>
            </div>
          </div>

          {result.receipt && (
            <div id="acknowledgement-receipt" style={{ marginBottom: 22 }}>
              <ComplaintReceipt receipt={result.receipt} />
            </div>
          )}

          <div className="card" style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <div>
                <span className="eyebrow-dark">Auto-Generated Packet</span>
                <h2 style={{ margin: 0, color: 'var(--navy)', fontSize: 21 }}>cybercrime.gov.in Draft Packet</h2>
              </div>
              <span className={`status-pill priority-${(result.automation?.priorityLevel || 'standard').toLowerCase()}`}>
                {result.automation?.priorityLevel} ({result.automation?.riskScore}/100)
              </span>
            </div>

            <div className="safety-banner" style={{ marginBottom: 14 }}>
              <div>
                <strong>Recommended Track:</strong> {packet.recommendedTrack}
                <div style={{ marginTop: 4 }}>{packet.part3ComplainantNote}</div>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13.5, color: 'var(--navy)' }}>Part 1 — Incident Details</strong>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => copyValue('p1', packet.part1IncidentDetails)}
                >
                  {copied === 'p1' ? 'Copied!' : 'Copy Part 1'}
                </button>
              </div>
              <pre style={{ background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 8, padding: 12, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, margin: 0 }}>
                {packet.part1IncidentDetails}
              </pre>
            </div>

            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 13.5, color: 'var(--navy)' }}>Part 2 — Suspect Details</strong>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => copyValue('p2', packet.part2SuspectDetails)}
                >
                  {copied === 'p2' ? 'Copied!' : 'Copy Part 2'}
                </button>
              </div>
              <pre style={{ background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 8, padding: 12, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, margin: 0 }}>
                {packet.part2SuspectDetails}
              </pre>
            </div>
          </div>

          {drafts.length > 0 && (
            <div className="card">
              <span className="eyebrow-dark">Platform Removal Drafts</span>
              <h2 style={{ margin: '0 0 12px', color: 'var(--navy)', fontSize: 20 }}>
                Takedown &amp; Escalation Notices
              </h2>
              {drafts.map((item) => (
                <div key={item.key} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 16, marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
                    <strong style={{ color: 'var(--navy)' }}>{item.name}</strong>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <a href={item.reportUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12 }}>
                        Official Form ↗
                      </a>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                        onClick={() => copyValue(item.key, `${item.draft.subject}\n\n${item.draft.body}`)}
                      >
                        {copied === item.key ? 'Copied!' : 'Copy Notice'}
                      </button>
                    </div>
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--teal-dark)', margin: '0 0 10px' }}>{item.guideTip}</p>
                  <pre style={{ background: '#F8FAFC', borderRadius: 8, padding: 12, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 12.5, margin: 0 }}>
                    {item.draft.subject}
                    {'\n\n'}
                    {item.draft.body}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="page-container">
      <section className="section" style={{ maxWidth: 920, margin: '0 auto' }}>
        <div className="section-head">
          <span className="eyebrow-dark">{c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>

        {/* Item 9: Prominent Emergency Help (1930 & cybercrime.gov.in) */}
        <div className="disclaimer-banner" style={{ marginBottom: 20, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ flex: '1 1 320px' }}>
            <strong style={{ display: 'block', marginBottom: 4 }}>{c.emergencyTitle}</strong>
            <span>{c.emergencyDesc}</span>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a href="tel:1930" className="btn btn-primary" style={{ padding: '8px 14px', fontSize: 13 }}>
              <PhoneCall size={14} /> {c.emergencyCall}
            </a>
            <a href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer" className="btn btn-outline" style={{ padding: '8px 14px', fontSize: 13 }}>
              {c.emergencyPortal} <ExternalLink size={13} />
            </a>
          </div>
        </div>

        {/* Item 3: Required Contact Source Request Banner */}
        <div className="safety-banner" style={{ marginBottom: 22 }}>
          <ShieldAlert size={19} style={{ flex: 'none', marginTop: 2 }} />
          <div>
            <strong>{c.contactRequestBanner}</strong>
          </div>
        </div>

        {error && (
          <div className="alert-banner" style={{ marginBottom: 18 }}>
            <ShieldAlert size={18} style={{ flex: 'none', marginTop: 2 }} />
            <div>{error}</div>
          </div>
        )}

        <form className="form-wrap" onSubmit={handleSubmit}>
          {/* Item 4: Optional Identity Hiding + Mandatory Contact Source */}
          <label className="anon-toggle">
            <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
            <div>
              <strong>{c.hideIdentityTitle}</strong>
              <span>{c.hideIdentityDesc}</span>
            </div>
          </label>

          {!anonymous && (
            <div className="form-grid">
              <div className="field">
                <label>{c.nameLabel}</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={c.namePlaceholder} />
              </div>
              <div className="field">
                <label>{isHindi ? 'आपका शहर / राज्य (वैकल्पिक)' : 'Your City / State (Optional)'}</label>
                <input
                  type="text"
                  value={victimCityState}
                  onChange={(e) => setVictimCityState(e.target.value)}
                  placeholder={isHindi ? 'उदा. पटना, बिहार' : 'e.g. Jaipur, Rajasthan'}
                />
              </div>
            </div>
          )}

          <div className="form-grid">
            <div className="field">
              <label>{c.contactTypeLabel}</label>
              <select
                value={contactType}
                onChange={(e) => {
                  setContactType(e.target.value);
                  setContactVerification(null);
                  setVerifyStatusMsg('');
                }}
                required
              >
                {CONTACT_TYPES.map((ct) => (
                  <option key={ct.value} value={ct.value}>
                    {isHindi ? ct.hi : ct.en}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{c.contactValueLabel}</label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={c.contactPlaceholder}
                required
              />
            </div>
          </div>

          {/* Item 1: Zero Paid Services / No SMS OTP — Phone saved as Unverified unless verified via Email or Instagram */}
          <div
            style={{
              marginBottom: 18,
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '12px 14px',
              background: '#F8FAFC'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ fontSize: 13 }}>
                <span
                  className="status-pill"
                  style={{
                    background: contactVerification ? '#D1FAE5' : '#FEF3C7',
                    color: contactVerification ? '#065F46' : '#92400E',
                    marginRight: 8
                  }}
                >
                  {contactVerification
                    ? isHindi
                      ? `सत्यापित (${contactVerification.method === 'email' ? 'Email' : 'Instagram'})`
                      : `Verified via ${contactVerification.method === 'email' ? 'Email' : 'Instagram'}`
                    : isHindi
                    ? 'असत्यापित (Unverified)'
                    : 'Unverified'}
                </span>
                <span style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                  {isHindi
                    ? 'फ़ोन नंबर तब तक Unverified के रूप में सहेजा जाता है जब तक आप ईमेल या Instagram से सत्यापन न करें।'
                    : 'Phone numbers are saved as Unverified unless you also verify by Email or Instagram.'}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setShowVerifyPanel((v) => !v)}
              >
                {showVerifyPanel
                  ? isHindi
                    ? 'पैनल बंद करें'
                    : 'Hide Verify Options'
                  : isHindi
                  ? 'ईमेल / Instagram से सत्यापित करें (वैकल्पिक)'
                  : 'Verify via Email or Instagram (Optional)'}
              </button>
            </div>

            {showVerifyPanel && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <div className="pill-options" style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    className={`pill-option ${verifyMethodTab === 'email' ? 'selected' : ''}`}
                    onClick={() => {
                      setVerifyMethodTab('email');
                      setVerifyErrorMsg('');
                    }}
                  >
                    {isHindi ? 'ईमेल से सत्यापित करें' : 'Verify by Email'}
                  </button>
                  <button
                    type="button"
                    className={`pill-option ${verifyMethodTab === 'instagram' ? 'selected' : ''}`}
                    onClick={() => {
                      setVerifyMethodTab('instagram');
                      setVerifyErrorMsg('');
                    }}
                  >
                    {isHindi ? 'Instagram से सत्यापित करें' : 'Verify by Instagram'}
                  </button>
                </div>

                {verifyErrorMsg && (
                  <div className="alert-banner" style={{ marginBottom: 10, padding: '8px 12px', fontSize: 12.5 }}>
                    {verifyErrorMsg}
                  </div>
                )}
                {verifyStatusMsg && (
                  <div className="safety-banner" style={{ marginBottom: 10, padding: '8px 12px', fontSize: 12.5 }}>
                    {verifyStatusMsg}
                  </div>
                )}

                {verifyMethodTab === 'email' ? (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        type="email"
                        value={verifyEmail || (contactType === 'email' ? contact : '')}
                        onChange={(e) => setVerifyEmail(e.target.value)}
                        placeholder={isHindi ? 'आपका ईमेल पता (जैसे you@gmail.com)' : 'Your email (e.g. you@gmail.com)'}
                        style={{ flex: '1 1 220px' }}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '8px 14px', fontSize: 12.5 }}
                        disabled={verifyLoading}
                        onClick={handleSendEmailCode}
                      >
                        {isHindi ? 'कोड भेजें' : 'Send Code'}
                      </button>
                    </div>
                    {verifyDevOtpHint && (
                      <div style={{ fontSize: 12, color: 'var(--teal-dark)', fontWeight: 600 }}>{verifyDevOtpHint}</div>
                    )}
                    {verifyChallengeToken && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          value={verifyOtp}
                          onChange={(e) => setVerifyOtp(e.target.value)}
                          placeholder={isHindi ? '4-अंकों का कोड डालें' : 'Enter 4-digit code'}
                          style={{ flex: '1 1 180px' }}
                        />
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '8px 14px', fontSize: 12.5 }}
                          disabled={verifyLoading}
                          onClick={handleConfirmEmailCode}
                        >
                          {isHindi ? 'ईमेल सत्यापित करें' : 'Confirm Email Code'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={verifyInstaHandle || (contactType === 'instagram' ? contact : '')}
                      onChange={(e) => setVerifyInstaHandle(e.target.value)}
                      placeholder={isHindi ? 'आपकी Instagram ID (जैसे @your_handle)' : 'Your Instagram handle (e.g. @your_handle)'}
                      style={{ flex: '1 1 220px' }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '8px 14px', fontSize: 12.5 }}
                      disabled={verifyLoading}
                      onClick={handleConfirmInstagram}
                    >
                      {isHindi ? 'Instagram ID सत्यापित करें' : 'Confirm Instagram Handle'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Item 2: Female Agent Request Option */}
          <label className="anon-toggle" style={{ background: '#F8F5FF', borderColor: '#DDD6FE' }}>
            <input
              type="checkbox"
              checked={preferFemaleAgent}
              onChange={(e) => setPreferFemaleAgent(e.target.checked)}
            />
            <div>
              <strong>{c.femaleAgentTitle}</strong>
              <span>{c.femaleAgentDesc}</span>
            </div>
          </label>

          {/* Item 5: Incident Category & Platform */}
          <div className="form-grid">
            <div className="field">
              <label>{c.incidentLabel}</label>
              <select value={incidentType} onChange={(e) => setIncidentType(e.target.value)} required>
                <option value="">{c.incidentSelect}</option>
                {INCIDENT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {isHindi ? type.hi : type.value}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>{c.platformLabel}</label>
              <select
                value={platformCategory}
                onChange={(e) => {
                  setPlatformCategory(e.target.value);
                  setProfileConfirmed('');
                }}
                required
              >
                {PLATFORM_CHOICES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {isHindi ? p.hi : p.value}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {platformCategory === 'Other' && (
            <div className="field">
              <label>{c.platformOtherLabel}</label>
              <input
                type="text"
                value={platformOther}
                onChange={(e) => setPlatformOther(e.target.value)}
                placeholder={c.platformOtherPlaceholder}
                required
              />
            </div>
          )}

          {isIntimateCase && (
            <div className="safety-banner">
              <Lock size={19} style={{ flex: 'none', marginTop: 2 }} />
              <div>{c.intimateBanner}</div>
            </div>
          )}

          {/* Item 5: Suspect Identifier, Real Name / I Don't Know, Deleted/Blocked */}
          <div className="form-grid">
            <div className="field">
              <label>{c.suspectIdLabels[platformCategory] || c.suspectIdLabels.Other}</label>
              <input
                type="text"
                value={suspectIdentifier}
                onChange={(e) => setSuspectIdentifier(e.target.value)}
                placeholder={c.suspectIdPlaceholders[platformCategory] || c.suspectIdPlaceholders.Other}
                required
              />
            </div>
            <div className="field">
              <label>{isHindi ? 'संदिग्ध प्रोफ़ाइल लिंक (वैकल्पिक)' : 'Suspect profile link (Optional)'}</label>
              <input
                type="url"
                value={suspectProfileUrl}
                onChange={(e) => setSuspectProfileUrl(e.target.value)}
                placeholder="https://instagram.com/username"
              />
            </div>
          </div>

          {/* Item 2: Suspect Profile Preview (Strictly inside complaint form only — zero scraping APIs) */}
          <SuspectProfilePreview
            platformCategory={platformCategory}
            suspectIdentifier={suspectIdentifier}
            profileConfirmed={profileConfirmed}
            onConfirmChange={setProfileConfirmed}
            onUploadProfileScreenshot={handleProofFiles}
            proofCount={proofScreenshots.length}
            language={language}
          />

          <label className="consent-row" style={{ cursor: 'pointer', background: '#F8FAFC', border: '1px solid var(--border)' }}>
            <input
              type="checkbox"
              checked={accountDeletedOrBlocked}
              onChange={(e) => setAccountDeletedOrBlocked(e.target.checked)}
            />
            <p>
              <strong>{c.deletedOrBlockedLabel}</strong>
              <br />
              <span>{c.deletedOrBlockedHint}</span>
            </p>
          </label>

          <div className="form-grid">
            <div className="field">
              <label>{c.suspectRealNameLabel}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  value={realNameUnknown ? c.iDontKnowBtn : suspectRealName}
                  disabled={realNameUnknown}
                  onChange={(e) => setSuspectRealName(e.target.value)}
                  placeholder={c.suspectRealNamePlaceholder}
                  required={!realNameUnknown}
                />
                <button
                  type="button"
                  className={`btn ${realNameUnknown ? 'btn-primary' : 'btn-outline'}`}
                  style={{ whiteSpace: 'nowrap', padding: '0 14px', fontSize: 12.5 }}
                  onClick={() => {
                    setRealNameUnknown((v) => !v);
                    setSuspectRealName('');
                  }}
                >
                  {c.iDontKnowBtn}
                </button>
              </div>
            </div>

            <div className="field">
              <label>{c.suspectOtherLabel}</label>
              <input
                type="text"
                value={suspectOtherDetails}
                onChange={(e) => setSuspectOtherDetails(e.target.value)}
                placeholder={c.suspectOtherPlaceholder}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label>{c.incidentDateLabel}</label>
              <input type="date" value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} />
            </div>
            <div className="field">
              <label>{c.urgencyLabel}</label>
              <div className="pill-options">
                {URGENCY_CHOICES.map((u) => (
                  <button
                    key={u.value}
                    type="button"
                    className={`pill-option ${urgency === u.value ? 'selected' : ''}`}
                    onClick={() => setUrgency(u.value)}
                  >
                    {isHindi ? u.hi : u.value}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="field full">
            <label>{c.assistanceLabel}</label>
            <div className="pill-options">
              <button
                type="button"
                className={`pill-option ${assistanceMode === 'agent_assisted' ? 'selected' : ''}`}
                onClick={() => setAssistanceMode('agent_assisted')}
              >
                {c.assistanceAgent}
              </button>
              <button
                type="button"
                className={`pill-option ${assistanceMode === 'guided_self_filing' ? 'selected' : ''}`}
                onClick={() => setAssistanceMode('guided_self_filing')}
              >
                {c.assistanceSelf}
              </button>
            </div>
          </div>

          <div className="field full">
            <label>{c.descriptionLabel}</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={c.descriptionPlaceholder}
              required
            />
          </div>

          {/* Item 5: Required Proof Screenshot Upload */}
          <div className="field full">
            <label>{c.proofLabel}</label>
            <div
              style={{
                border: '1.5px dashed var(--teal)',
                borderRadius: 10,
                padding: 16,
                background: '#F8FAFC'
              }}
            >
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'var(--teal)',
                  color: '#fff',
                  padding: '9px 16px',
                  borderRadius: 8,
                  cursor: proofScreenshots.length >= 4 ? 'not-allowed' : 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 8
                }}
              >
                <Upload size={15} />
                <span>
                  {isHindi
                    ? `स्क्रीनशॉट चुनें (${proofScreenshots.length}/4)`
                    : `Upload Proof Screenshots (${proofScreenshots.length}/4)`}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={proofScreenshots.length >= 4}
                  onChange={handleProofFiles}
                  style={{ display: 'none' }}
                />
              </label>
              <div className="hint" style={{ marginTop: 2 }}>{c.proofHint}</div>

              {proofScreenshots.length > 0 && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                  {proofScreenshots.map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        position: 'relative',
                        width: 96,
                        height: 96,
                        borderRadius: 8,
                        overflow: 'hidden',
                        border: '1px solid var(--border)',
                        background: '#fff'
                      }}
                    >
                      <img src={item.dataUrl} alt={item.label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button
                        type="button"
                        aria-label="Remove screenshot"
                        onClick={() => setProofScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          border: 'none',
                          background: 'rgba(176, 65, 62, 0.92)',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <label className="consent-row" style={{ cursor: 'pointer', background: '#FFF8E6', border: '1px solid #F2D98A' }}>
            <input type="checkbox" checked={isMinor} onChange={(e) => setIsMinor(e.target.checked)} />
            <p style={{ color: '#7A5B00' }}>
              <strong>{c.minorLabel}</strong>
            </p>
          </label>

          {assistanceMode === 'agent_assisted' && (
            <label className="consent-row" style={{ cursor: 'pointer', background: 'var(--teal-tint)', border: '1px solid #B7DEDB' }}>
              <input
                type="checkbox"
                checked={authorizationAccepted}
                onChange={(e) => setAuthorizationAccepted(e.target.checked)}
              />
              <p style={{ color: 'var(--teal-dark)' }}>
                <strong>{c.authLabel}</strong>
              </p>
            </label>
          )}

          <label className="consent-row" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={consentAccepted} onChange={(e) => setConsentAccepted(e.target.checked)} required />
            <p>{c.consentLabel}</p>
          </label>

          {/* Item 6: Clear Data Safety Message */}
          <div className="safety-banner" style={{ marginBottom: 18 }}>
            <Lock size={17} style={{ flex: 'none', marginTop: 2 }} />
            <strong>{c.dataSafetyNotice}</strong>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? c.submittingBtn : c.submitBtn}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
