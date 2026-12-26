import React from 'react';
import { safeExternalUrl } from '../lib/security';
import { useLanguage } from '../i18n/LanguageContext';

export default function MemberModal({ member, onClose }) {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  if (!member) return null;

  const loc = isHi && member.hi ? { ...member, ...member.hi } : member;

  const initials = (member.name || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const imgSrc = member.photoUrl && (member.photoUrl.startsWith('data:image/') ? member.photoUrl : safeExternalUrl(member.photoUrl));

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" style={{ width: 460, textAlign: 'center' }}>
        <button type="button" className="modal-close" aria-label="Close profile" onClick={onClose}>
          ✕
        </button>
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: '50%',
            background: 'var(--navy)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'Fraunces, serif',
            fontWeight: 700,
            fontSize: 34,
            margin: '0 auto 16px',
            overflow: 'hidden'
          }}
        >
          {imgSrc ? <img src={imgSrc} alt={member.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
        </div>
        <h2 style={{ margin: '0 0 4px', color: 'var(--navy)' }}>{member.name}</h2>
        <div
          style={{
            fontSize: 12.5,
            color: 'var(--teal-dark)',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.03em',
            marginBottom: 8
          }}
        >
          {loc.role}
        </div>
        {loc.award && <span className="award-badge" style={{ marginBottom: 14 }}>★ {loc.award}</span>}
        {loc.languages?.length > 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14 }}>
            {isHi ? 'भाषाएं:' : 'Languages:'} {loc.languages.join(' · ')}
          </div>
        )}
        <p style={{ fontSize: 13.5, color: 'var(--text)', lineHeight: 1.65, textAlign: 'left', margin: 0 }}>
          {loc.bio || (isHi ? 'R.A.K.S.H.A के माध्यम से पीड़ितों की गोपनीय सहायता करते हुए।' : 'Supporting survivors confidentially through R.A.K.S.H.A.')}
        </p>
      </div>
    </div>
  );
}
