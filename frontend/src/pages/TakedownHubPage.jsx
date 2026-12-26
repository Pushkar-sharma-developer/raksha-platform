import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Lock, ShieldCheck } from 'lucide-react';
import { takedownPlatforms } from '../data/platforms';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';

export default function TakedownHubPage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).takedown;
  const isHi = language === 'hi';

  const [platform, setPlatform] = useState('Instagram');
  const [incidentType, setIncidentType] = useState('Non-consensual intimate / morphed image');
  const [suspectHandle, setSuspectHandle] = useState('');
  const [profileUrl, setProfileUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [generated, setGenerated] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleGenerate(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest('/api/ai/takedown-draft', {
        method: 'POST',
        body: { platform, incidentType, suspectHandle, profileUrl, targetUrl, description }
      });
      setGenerated(data);
    } catch {
      setGenerated({
        platform,
        subject: `URGENT: Non-Consensual Content / Harassment Takedown Request (${platform})`,
        body: `To the Trust & Safety / India Grievance Officer (${platform}),\n\nI am reporting non-consensual imagery / harassment from ${suspectHandle || '[handle]'} (${profileUrl || '[profile URL]'}).\nUnder India's IT Rules 2021 (Rule 3(2)(b)), non-consensual intimate or morphed imagery must be disabled within 24 hours.\n\nDetails: ${description || 'Offending account is threatening or sharing non-consensual images.'}`
      });
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    if (!generated) return;
    navigator.clipboard?.writeText(`Subject: ${generated.subject}\n\n${generated.body}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  return (
    <div className="page-container">
      <section className="section">
        <div className="section-head">
          <span className="eyebrow-dark">{c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>

        <div className="safety-banner" style={{ marginBottom: 28 }}>
          <Lock size={20} style={{ flex: 'none', marginTop: 2 }} />
          <div>
            {isHi ? (
              <>
                <strong>StopNCII.org पहला कदम क्यों है:</strong> यदि फ़ोटो अभी भी आपके फ़ोन में है, तो StopNCII बिना अपलोड किए उसका हैश बनाता है ताकि Instagram/Facebook पर उसे अपलोड करना तुरंत ब्लॉक हो सके। भारत के <strong>IT Rules 2021</strong> के तहत प्लेटफॉर्म को 24 घंटे में ऐसी सामग्री हटानी होती है।
              </>
            ) : (
              <>
                <strong>Why StopNCII.org is Step 1:</strong> If the photo/video is still on your device, StopNCII hashes it locally on your phone (zero upload) so Instagram, Facebook, TikTok, Reddit, and Snap automatically detect and block any upload attempts. Under India’s <strong>IT Rules 2021 (Rule 3(2)(b))</strong>, platforms must remove reported non-consensual intimate images within <strong>24 hours</strong>.
              </>
            )}
          </div>
        </div>

        <div className="grid-2" style={{ marginBottom: 38 }}>
          {takedownPlatforms.map((p) => {
            const loc = isHi && p.hi ? p.hi : p;
            return (
              <div key={p.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                <div>
                  <span className="award-badge" style={{ marginBottom: 8 }}>{loc.badge}</span>
                  <h3 style={{ margin: '0 0 8px', color: 'var(--navy)', fontSize: 17 }}>{loc.name}</h3>
                  <p style={{ fontSize: 13.5, color: 'var(--text-muted)', margin: '0 0 12px' }}>{loc.summary}</p>
                  <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text)' }}>
                    {loc.steps.map((s) => (
                      <li key={s} style={{ marginBottom: 5 }}>
                        {s}
                      </li>
                    ))}
                  </ol>
                </div>
                <div>
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary" style={{ fontSize: 13 }}>
                    {isHi ? 'आधिकारिक पोर्टल खोलें' : 'Open Official Portal'} <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        <div className="form-wrap">
          <div style={{ marginBottom: 18 }}>
            <span className="eyebrow-dark">{isHi ? 'ऑटोमेशन टूल' : 'Automation Tool'}</span>
            <h2 style={{ margin: '0 0 6px', color: 'var(--navy)' }}>{c.genTitle}</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
              {isHi
                ? 'संदिग्ध अकाउंट का विवरण लिखें और तुरंत टेकडाउन नोटिस कॉपी करें।'
                : 'Fill in the offending account details to generate an instant takedown notice citing Indian IT Rules 2021.'}
            </p>
          </div>

          <form onSubmit={handleGenerate}>
            <div className="form-grid">
              <div className="field">
                <label>{isHi ? 'प्लेटफॉर्म' : 'Platform'}</label>
                <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                  <option>Instagram</option>
                  <option>Facebook</option>
                  <option>WhatsApp</option>
                  <option>Telegram</option>
                  <option>X (Twitter)</option>
                  <option>YouTube</option>
                  <option>Google Search</option>
                  <option>Snapchat</option>
                </select>
              </div>
              <div className="field">
                <label>{isHi ? 'उल्लंघन का प्रकार' : 'Violation Type'}</label>
                <select value={incidentType} onChange={(e) => setIncidentType(e.target.value)}>
                  <option>Non-consensual intimate / morphed image</option>
                  <option>Sextortion / blackmail threat</option>
                  <option>Impersonation / fake account</option>
                  <option>Severe harassment / doxxing</option>
                </select>
              </div>
              <div className="field">
                <label>{isHi ? 'संदिग्ध यूज़रनेम / फ़ोन नंबर' : 'Offending username / handle / phone'}</label>
                <input type="text" value={suspectHandle} onChange={(e) => setSuspectHandle(e.target.value)} placeholder="@fake_account or +91..." />
              </div>
              <div className="field">
                <label>{isHi ? 'संदिग्ध प्रोफ़ाइल लिंक' : 'Offending Profile URL'}</label>
                <input type="url" value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div className="field full">
                <label>{isHi ? 'पोस्ट / लीक लिंक (यदि उपलब्ध हो)' : 'Direct Post / Leak URL (if already posted)'}</label>
                <input type="url" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="https://..." />
              </div>
              <div className="field full">
                <label>{isHi ? 'संक्षिप्त विवरण (वैकल्पिक)' : 'Short summary of abuse (optional)'}</label>
                <textarea
                  style={{ minHeight: 80 }}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isHi ? 'संक्षेप में लिखें कि संदिग्ध अकाउंट कैसे धमकी दे रहा है या फ़ोटो पोस्ट कर रहा है...' : 'Explain briefly how the account is threatening or publishing non-consensual content...'}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <Link to="/file" style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--teal-dark)', textDecoration: 'underline' }}>
                {isHi ? 'हमारे प्रशिक्षित एजेंट से मदद लें →' : 'Want a trained Agent to assist you? File a Complaint →'}
              </Link>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                <ShieldCheck size={16} /> {loading ? (isHi ? 'तैयार हो रहा है...' : 'Generating...') : c.genBtn}
              </button>
            </div>
          </form>

          {generated && (
            <div style={{ marginTop: 22, background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 10, flexWrap: 'wrap' }}>
                <strong style={{ color: 'var(--navy)' }}>
                  {isHi ? `टेकडाउन नोटिस (${generated.platform})` : `Takedown Notice (${generated.platform})`}
                </strong>
                <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={handleCopy}>
                  <Copy size={14} /> {copied ? (isHi ? 'कॉपी हो गया!' : 'Copied!') : (isHi ? 'पूरा नोटिस कॉपी करें' : 'Copy Full Notice')}
                </button>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Subject: {generated.subject}</div>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13 }}>{generated.body}</pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
