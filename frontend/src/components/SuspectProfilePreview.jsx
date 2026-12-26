import React, { useEffect, useState } from 'react';
import { ExternalLink, ShieldCheck, Upload } from 'lucide-react';

const IG_RESERVED_PATHS = new Set([
  'p',
  'reel',
  'reels',
  'stories',
  'explore',
  'tv',
  'direct',
  'accounts',
  'about',
  'legal',
  'developer',
  'privacy'
]);

export function extractInstagramUsername(raw = '') {
  let clean = String(raw || '').trim();
  if (!clean) return '';

  // Strip full Instagram URL prefix if pasted
  const urlMatch = clean.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#\s]+)/i);
  if (urlMatch) {
    clean = urlMatch[1];
  } else if (/^https?:\/\//i.test(clean)) {
    return '';
  }

  clean = clean.replace(/^@+/, '').split(/[/?#\s]/)[0].trim();
  if (!clean || IG_RESERVED_PATHS.has(clean.toLowerCase())) return '';
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(clean)) return '';
  return clean;
}

export function buildFacebookProfileUrl(raw = '') {
  const clean = String(raw || '').trim();
  if (!clean) return '';

  const fbUrl = clean.match(/^(https?:\/\/(?:www\.|m\.|mbasic\.)?facebook\.com\/[^\s]+)/i);
  if (fbUrl) {
    return fbUrl[1];
  }
  if (/^https?:\/\//i.test(clean)) return '';

  const handle = clean.replace(/^@+/, '').split(/[/?#\s]/)[0].trim();
  if (!handle || handle.length < 2) return '';
  return `https://www.facebook.com/${encodeURIComponent(handle)}`;
}

export default function SuspectProfilePreview({
  platformCategory,
  suspectIdentifier,
  profileConfirmed,
  onConfirmChange,
  onUploadProfileScreenshot,
  proofCount,
  language
}) {
  const isHi = language === 'hi';
  const isHinglish = language === 'hinglish';

  const rawIgUsername = platformCategory === 'Instagram' ? extractInstagramUsername(suspectIdentifier) : '';
  const [debouncedIg, setDebouncedIg] = useState(rawIgUsername);
  const [frameLoaded, setFrameLoaded] = useState(false);

  useEffect(() => {
    setFrameLoaded(false);
    const timer = setTimeout(() => {
      setDebouncedIg(rawIgUsername);
    }, 380);
    return () => clearTimeout(timer);
  }, [rawIgUsername]);

  const fbUrl = platformCategory === 'Facebook' ? buildFacebookProfileUrl(suspectIdentifier) : '';

  if (platformCategory !== 'Instagram' && platformCategory !== 'Facebook') {
    return null;
  }

  if (platformCategory === 'Instagram' && !debouncedIg) {
    return null;
  }

  if (platformCategory === 'Facebook' && !fbUrl) {
    return null;
  }

  const questionTitle = isHi
    ? 'क्या आप इसी व्यक्ति के बारे में शिकायत कर रहे हैं?'
    : isHinglish
    ? 'Kya aap isi person ke baare mein complaint kar rahe hain?'
    : 'Is this the person you are complaining about?';

  const confirmOptions = [
    { value: 'yes', label: isHi ? 'हाँ (Yes)' : 'Yes' },
    { value: 'no', label: isHi ? 'नहीं (No)' : 'No' },
    { value: 'not_sure', label: isHi ? 'पक्का नहीं (Not sure)' : 'Not sure' }
  ];

  const igProfileUrl = `https://www.instagram.com/${encodeURIComponent(debouncedIg)}/`;
  const igEmbedUrl = `https://www.instagram.com/${encodeURIComponent(debouncedIg)}/embed/`;

  return (
    <div
      style={{
        marginBottom: 18,
        border: '1.5px solid #B7DEDB',
        borderRadius: 12,
        padding: 16,
        background: '#F4F9F9'
      }}
    >
      {platformCategory === 'Instagram' ? (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 10
            }}
          >
            <div>
              <strong style={{ color: 'var(--navy)', fontSize: 14, display: 'block' }}>
                {isHi
                  ? `संदिग्ध Instagram प्रोफ़ाइल प्रीव्यू (@${debouncedIg})`
                  : `Suspect Instagram Profile Preview (@${debouncedIg})`}
              </strong>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {isHi
                  ? 'आधिकारिक Instagram एम्बेड द्वारा पब्लिक प्रोफ़ाइल की DP और नाम दिखाया जा रहा है।'
                  : "Shown using Instagram's official embed (works on public accounts with embeds enabled)."}
              </span>
            </div>
            <span className="award-badge" style={{ margin: 0 }}>
              Official Embed
            </span>
          </div>

          <div
            style={{
              position: 'relative',
              maxWidth: 440,
              margin: '0 auto 12px',
              borderRadius: 12,
              overflow: 'hidden',
              background: '#FFFFFF',
              border: '1px solid var(--border)',
              minHeight: 440
            }}
          >
            {!frameLoaded && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-muted)',
                  fontSize: 13,
                  background: '#FFFFFF'
                }}
              >
                {isHi ? 'आधिकारिक Instagram प्रोफ़ाइल प्रीव्यू लोड हो रहा है...' : 'Loading official Instagram preview...'}
              </div>
            )}
            <iframe
              key={debouncedIg}
              src={igEmbedUrl}
              title={`Instagram profile preview for @${debouncedIg}`}
              onLoad={() => setFrameLoaded(true)}
              loading="lazy"
              style={{
                width: '100%',
                height: 460,
                border: 'none',
                display: 'block',
                background: '#FFFFFF'
              }}
            />
          </div>

          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '10px 12px',
              marginBottom: 12,
              fontSize: 12.5,
              color: 'var(--text-muted)'
            }}
          >
            <div style={{ marginBottom: 8 }}>
              {isHi
                ? 'यदि प्रोफ़ाइल प्राइवेट, डिलीट, ब्लॉक या असमर्थित होने के कारण प्रीव्यू नहीं दिख रहा है, तो "Open Profile" खोलें और प्रोफ़ाइल का स्क्रीनशॉट अपलोड करें।'
                : 'If the preview did not load (private, deleted, blocked, or embed-disabled), use Open profile and upload a screenshot of the profile.'}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <a
                href={igProfileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline"
                style={{ padding: '7px 14px', fontSize: 12.5 }}
              >
                {isHi ? 'प्रोफ़ाइल खोलें (Open profile)' : 'Open profile'} <ExternalLink size={13} />
              </a>
              <label
                className="btn btn-primary"
                style={{
                  padding: '7px 14px',
                  fontSize: 12.5,
                  cursor: proofCount >= 4 ? 'not-allowed' : 'pointer',
                  opacity: proofCount >= 4 ? 0.65 : 1
                }}
              >
                <Upload size={13} />{' '}
                {isHi ? 'प्रोफ़ाइल स्क्रीनशॉट अपलोड करें' : 'Upload profile screenshot'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={proofCount >= 4}
                  onChange={onUploadProfileScreenshot}
                  style={{ display: 'none' }}
                />
              </label>
            </div>
          </div>
        </>
      ) : (
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 14,
            marginBottom: 12
          }}
        >
          <strong style={{ color: 'var(--navy)', fontSize: 14, display: 'block', marginBottom: 4 }}>
            {isHi ? 'संदिग्ध Facebook प्रोफ़ाइल जांचें' : 'Suspect Facebook Profile Verification'}
          </strong>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 10px' }}>
            {isHi
              ? 'Facebook प्रोफ़ाइल सीधे खोलकर पहचान सुनिश्चित करें और प्रोफ़ाइल का स्क्रीनशॉट अपलोड करें।'
              : 'Open the Facebook profile directly to check the account and upload a screenshot of the profile.'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <a
              href={fbUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline"
              style={{ padding: '7px 14px', fontSize: 12.5 }}
            >
              {isHi ? 'प्रोफ़ाइल खोलें (Open profile)' : 'Open profile'} <ExternalLink size={13} />
            </a>
            <label
              className="btn btn-primary"
              style={{
                padding: '7px 14px',
                fontSize: 12.5,
                cursor: proofCount >= 4 ? 'not-allowed' : 'pointer',
                opacity: proofCount >= 4 ? 0.65 : 1
              }}
            >
              <Upload size={13} />{' '}
              {isHi ? 'प्रोफ़ाइल स्क्रीनशॉट अपलोड करें' : 'Upload profile screenshot'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={proofCount >= 4}
                onChange={onUploadProfileScreenshot}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>
      )}

      {/* Profile identity confirmation question */}
      <div style={{ paddingTop: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          <ShieldCheck size={15} color="#0E7C7B" />
          <span>{questionTitle}</span>
        </div>
        <div className="pill-options">
          {confirmOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`pill-option ${profileConfirmed === opt.value ? 'selected' : ''}`}
              onClick={() => onConfirmChange(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {profileConfirmed === 'no' && (
          <div style={{ fontSize: 12, color: '#92400E', marginTop: 8, fontWeight: 600 }}>
            {isHi
              ? 'कृपया सही यूज़रनेम या प्रोफ़ाइल लिंक दोबारा जांचें ताकि गलत व्यक्ति की शिकायत न हो।'
              : 'Please double-check the exact username or profile link above so the right account is reported.'}
          </div>
        )}
      </div>
    </div>
  );
}
