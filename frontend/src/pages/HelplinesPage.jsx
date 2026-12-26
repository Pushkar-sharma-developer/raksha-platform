import React from 'react';
import { ExternalLink, PhoneCall } from 'lucide-react';
import { helplines } from '../data/helplines';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';

export default function HelplinesPage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).helplines;
  const isHi = language === 'hi';

  return (
    <div className="page-container">
      <section className="section">
        <div className="section-head">
          <span className="eyebrow-dark">{c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>

        <div className="grid-2">
          {helplines.map((h) => {
            const loc = isHi && h.hi ? h.hi : h;
            return (
              <div className="card card-hover" key={h.name} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                <div>
                  <span className="award-badge" style={{ marginBottom: 8 }}>{loc.tag}</span>
                  <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--navy)' }}>{loc.name}</h3>
                  <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: 0 }}>{loc.desc}</p>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <a
                    href={`tel:${h.number}`}
                    className="btn"
                    style={{ background: 'var(--teal-tint)', color: 'var(--teal-dark)', padding: '8px 14px', fontSize: 13 }}
                  >
                    <PhoneCall size={14} /> {isHi ? `कॉल करें ${h.number}` : `Call ${h.number}`}
                  </a>
                  <a
                    href={h.site}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline"
                    style={{ padding: '8px 14px', fontSize: 13 }}
                  >
                    {isHi ? 'आधिकारिक वेबसाइट' : 'Official Site'} <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
