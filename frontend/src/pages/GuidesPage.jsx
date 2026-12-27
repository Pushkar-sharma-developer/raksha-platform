import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { safetyGuides } from '../data/guides';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';
import { applyRouteSeo } from '../lib/seo';

export default function GuidesPage() {
  const { slug } = useParams();
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).guides;
  const isHi = language === 'hi';

  const activeGuide = slug ? safetyGuides.find((g) => g.slug === slug) : null;
  const activeLoc = activeGuide ? (isHi && activeGuide.hi ? activeGuide.hi : activeGuide) : null;

  useEffect(() => {
    if (activeLoc) {
      applyRouteSeo({
        pathname: `/guides/${activeGuide.slug}`,
        title: `${activeLoc.title} | R.A.K.S.H.A`,
        description: activeLoc.dek,
        language
      });
    } else {
      applyRouteSeo({
        pathname: '/guides',
        title: isHi ? 'सुरक्षा गाइड और कानूनी अधिकार | R.A.K.S.H.A' : 'Safety Guides & Legal Rights — Cyber Harassment Help | R.A.K.S.H.A',
        description: isHi
          ? 'ऑनलाइन ब्लैकमेल, मॉर्फ्ड फ़ोटो, सेक्सटॉर्शन और भारत के साइबर कानूनों पर मुफ़्त हिंदी व अंग्रेज़ी सुरक्षा गाइड।'
          : 'Free safety guides on online blackmail, morphed photos, hacked Instagram accounts, StopNCII takedowns, and Indian cyber laws.',
        language
      });
    }
  }, [activeGuide, activeLoc, isHi, language]);

  if (slug && activeGuide && activeLoc) {
    const related = safetyGuides.filter((g) => g.slug !== activeGuide.slug).slice(0, 3);
    return (
      <div className="article-container">
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
          <Link to="/" style={{ textDecoration: 'underline' }}>{isHi ? 'होम' : 'Home'}</Link> /{' '}
          <Link to="/guides" style={{ textDecoration: 'underline' }}>{isHi ? 'सुरक्षा गाइड' : 'Safety Guides'}</Link> / {activeLoc.eyebrow}
        </div>
        <span className="eyebrow-dark">{activeLoc.eyebrow}</span>
        <h1 style={{ fontSize: 30, margin: '4px 0 10px', color: 'var(--navy)', lineHeight: 1.2 }}>{activeLoc.title}</h1>
        <p style={{ fontSize: 16, color: 'var(--text-muted)', margin: '0 0 28px' }}>{activeLoc.dek}</p>

        {activeLoc.checklist && (
          <ul className="safety-checklist">
            {activeLoc.checklist.map((item) => (
              <li key={item}>
                <span className="tick">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}

        {activeLoc.sections?.map((sec) => (
          <section key={sec.heading} style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 20, margin: '24px 0 8px', color: 'var(--navy)' }}>{sec.heading}</h2>
            {sec.paragraphs.map((p) => (
              <p key={p} style={{ fontSize: 15, margin: '0 0 12px', color: 'var(--text)' }}>
                {p}
              </p>
            ))}
          </section>
        ))}

        <div className="safety-banner" style={{ marginTop: 28 }}>
          <div>
            <strong>{isHi ? 'क्या आपको अभी इन कदमों को लागू करने में मदद चाहिए?' : 'Need help applying these steps right now?'}</strong>{' '}
            <Link to="/file" style={{ textDecoration: 'underline', fontWeight: 700 }}>
              {isHi ? 'R.A.K.S.H.A को अपनी समस्या बताएं (गोपनीय)' : 'Tell R.A.K.S.H.A what happened (anonymously)'}
            </Link>{' '}
            {isHi ? 'या हमारा' : 'or open our'}{' '}
            <Link to="/takedown" style={{ textDecoration: 'underline', fontWeight: 700 }}>
              {isHi ? 'फ़ोटो टेकडाउन हब खोलें' : 'Photo Takedown Hub'}
            </Link>
            .
          </div>
        </div>

        <div style={{ marginTop: 42, paddingTop: 28, borderTop: '1px solid var(--border)' }}>
          <h2 style={{ fontSize: 18, color: 'var(--navy)', margin: '0 0 14px' }}>
            {isHi ? 'अन्य संबंधित गाइड' : 'Related Guides'}
          </h2>
          <div style={{ display: 'grid', gap: 12 }}>
            {related.map((r) => {
              const rLoc = isHi && r.hi ? r.hi : r;
              return (
                <Link key={r.slug} to={`/guides/${r.slug}`} className="card card-hover" style={{ padding: '16px 18px' }}>
                  <strong style={{ color: 'var(--navy)', fontSize: 14.5, display: 'block' }}>{rLoc.title}</strong>
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{rLoc.dek}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="article-container">
      <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
        <Link to="/" style={{ textDecoration: 'underline' }}>{isHi ? 'होम' : 'Home'}</Link> / {isHi ? 'सुरक्षा गाइड' : 'Safety Guides'}
      </div>
      <span className="eyebrow-dark">{c.eyebrow}</span>
      <h1 style={{ fontSize: 30, margin: '4px 0 10px', color: 'var(--navy)' }}>{c.title}</h1>
      <p style={{ fontSize: 15.5, color: 'var(--text-muted)', margin: '0 0 28px' }}>{c.subtitle}</p>

      <div style={{ display: 'grid', gap: 14 }}>
        {safetyGuides.map((g) => {
          const loc = isHi && g.hi ? g.hi : g;
          return (
            <Link key={g.slug} to={`/guides/${g.slug}`} className="card card-hover" style={{ padding: '20px 22px' }}>
              <span className="eyebrow-dark" style={{ marginBottom: 4 }}>{loc.eyebrow}</span>
              <h2 style={{ fontSize: 18, margin: '0 0 6px', color: 'var(--navy)' }}>{loc.title}</h2>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>{loc.dek}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
