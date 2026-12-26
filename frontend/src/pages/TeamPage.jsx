import React, { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { defaultLeadership } from '../data/founders';
import { safeExternalUrl } from '../lib/security';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';
import MemberModal from '../components/MemberModal';

export default function TeamPage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).team;
  const isHi = language === 'hi';
  const [members, setMembers] = useState(defaultLeadership);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    apiRequest('/api/agents/public')
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) setMembers(list);
      })
      .catch(() => {});
  }, []);

  const leaders = members.filter((m) => m.isLeadership);
  const agents = members.filter((m) => !m.isLeadership);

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
    <div className="page-container">
      <section className="section">
        <div className="section-head">
          <span className="eyebrow-dark">{c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>

        <h2 style={{ fontSize: 19, color: 'var(--navy)', marginBottom: 14 }}>
          {isHi ? 'संस्थापक और नेतृत्व' : 'Founders & Leadership'}
        </h2>
        <div className="grid-2" style={{ marginBottom: 34 }}>
          {leaders.map((m) => {
            const loc = isHi && m.hi ? { ...m, ...m.hi } : m;
            return (
              <div key={m._id} className="founder-card" onClick={() => setSelected(m)}>
                <div className="avatar">{avatarNode(m)}</div>
                <div>
                  <h3>{m.name}</h3>
                  <div className="role">{loc.role}</div>
                  {(loc.award || (m.name || '').includes('Pushkar')) && (
                    <span className="award-badge">★ {loc.award || 'IBR Achiever — India Book of Records'}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <h2 style={{ fontSize: 19, color: 'var(--navy)', marginBottom: 14 }}>
          {isHi ? 'प्रशिक्षित सहायता एजेंट टीम' : 'Trained Support Agent Team'}
        </h2>
        {agents.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)', fontSize: 14 }}>
            {isHi
              ? 'प्रशिक्षित एजेंट्स को एडमिन पैनल के माध्यम से जोड़ा जा सकता है। तब तक संस्थापक स्वयं मामलों की देखरेख कर रहे हैं।'
              : 'Trained support agents can be added from the Admin Console under Team & Agents. Meanwhile, leadership actively oversees incoming reports.'}
          </div>
        ) : (
          <div className="grid-3">
            {agents.map((m) => (
              <div key={m._id} className="founder-card" onClick={() => setSelected(m)}>
                <div className="avatar">{avatarNode(m)}</div>
                <div>
                  <h3>{m.name}</h3>
                  <div className="role">
                    {m.role || 'Support Agent'}
                    {m.gender === 'female' ? ' · Female Agent' : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <MemberModal member={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
