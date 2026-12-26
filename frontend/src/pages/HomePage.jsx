import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Lock, ShieldAlert, Smartphone, UserX } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest } from '../lib/api';
import { defaultLeadership } from '../data/founders';
import { safeExternalUrl } from '../lib/security';
import MemberModal from '../components/MemberModal';

const SITUATION_ICONS = [ShieldAlert, UserX, Smartphone, Lock];

export default function HomePage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [leaders, setLeaders] = useState(defaultLeadership);
  const [selectedMember, setSelectedMember] = useState(null);

  useEffect(() => {
    apiRequest('/api/agents/public')
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          const found = list.filter((m) => m.isLeadership);
          if (found.length > 0) setLeaders(found);
        }
      })
      .catch(() => {});
  }, []);

  function avatarNode(m) {
    const src = m.photoUrl && (m.photoUrl.startsWith('data:image/') ? m.photoUrl : safeExternalUrl(m.photoUrl));
    if (src) return <img src={src} alt={m.name} />;
    return (m.name || '?')
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div>
            <span className="eyebrow">● {t.home.eyebrow}</span>
            <h1>{t.home.h1}</h1>
            <p className="lead">{t.home.lead}</p>
            <div className="hero-ctas">
              <Link className="btn btn-primary" to="/file">
                {t.home.ctaFile}
              </Link>
              <Link className="btn btn-gold" to="/takedown">
                {t.home.ctaTakedown}
              </Link>
              <Link className="btn btn-ghost" to="/track">
                {t.home.ctaTrack}
              </Link>
            </div>
          </div>

          <div className="seal-wrap" aria-hidden="true">
            <svg viewBox="0 0 200 200" fill="none">
              <circle cx="100" cy="100" r="92" stroke="#8FD4C8" strokeWidth="1.5" strokeDasharray="3 5" />
              <circle cx="100" cy="100" r="74" fill="rgba(14,124,123,0.12)" stroke="#0E7C7B" strokeWidth="1.5" />
              <path
                className="shield-path"
                d="M100 46 L138 60 V96 C138 122 122 140 100 150 C78 140 62 122 62 96 V60 Z"
                fill="#0E7C7B"
                opacity="0.92"
                stroke="#8FD4C8"
                strokeWidth="1"
              />
              <path d="M84 100 L96 112 L118 86" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <text x="100" y="176" textAnchor="middle" fill="#C9D6E8" fontFamily="IBM Plex Mono" fontSize="9" letterSpacing="2">
                {t.home.sealLabel}
              </text>
            </svg>
          </div>
        </div>
      </section>

      <div className="page-container">
        <div className="steps">
          {t.home.steps.map((s) => (
            <div className="step-card" key={s.num}>
              <div className="step-num">{s.num}</div>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>

        <section className="section">
          <div className="section-head">
            <span className="eyebrow-dark">{t.home.quickEyebrow}</span>
            <h2>{t.home.quickTriageTitle}</h2>
            <p>{t.home.quickTriageSub}</p>
          </div>
          <div className="grid-4">
            {t.home.quickSituations.map((item, idx) => {
              const Icon = SITUATION_ICONS[idx % SITUATION_ICONS.length];
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="card card-hover"
                  style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}
                >
                  <div>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: 'var(--teal-tint)',
                        color: 'var(--teal-dark)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 12
                      }}
                    >
                      <Icon size={20} />
                    </div>
                    <h3 style={{ fontSize: 16, margin: '0 0 6px', color: 'var(--navy)' }}>{item.title}</h3>
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>{item.desc}</p>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--teal-dark)' }}>{item.actionLabel}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="section" style={{ paddingTop: 10 }}>
          <div className="section-head">
            <span className="eyebrow-dark">{t.home.foundersEyebrow}</span>
            <h2>{t.home.foundersTitle}</h2>
            <p>{t.home.foundersSub}</p>
          </div>
          <div className="grid-2">
            {leaders.map((m) => (
              <div
                key={m._id}
                role="button"
                tabIndex={0}
                className="founder-card"
                onClick={() => setSelectedMember(m)}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedMember(m)}
              >
                <div className="avatar">{avatarNode(m)}</div>
                <div>
                  <h3>{m.name}</h3>
                  <div className="role">{m.role}</div>
                  {(m.award || (m.name || '').includes('Pushkar')) && (
                    <span className="award-badge">★ IBR Achiever — India Book of Records</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="disclaimer-banner" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flex: '1 1 360px' }}>
            <AlertTriangle size={18} style={{ flex: 'none', marginTop: 2 }} />
            <div>{t.home.dangerAlert}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a href="tel:112" className="btn btn-outline" style={{ padding: '7px 12px', fontSize: 12.5 }}>
              112 Police
            </a>
            <a href="tel:1930" className="btn btn-outline" style={{ padding: '7px 12px', fontSize: 12.5 }}>
              1930 Cyber Crime
            </a>
            <a href="tel:181" className="btn btn-outline" style={{ padding: '7px 12px', fontSize: 12.5 }}>
              181 Women
            </a>
            <a href="tel:1098" className="btn btn-outline" style={{ padding: '7px 12px', fontSize: 12.5 }}>
              1098 Childline
            </a>
          </div>
        </div>
      </div>

      <MemberModal member={selectedMember} onClose={() => setSelectedMember(null)} />
    </>
  );
}
