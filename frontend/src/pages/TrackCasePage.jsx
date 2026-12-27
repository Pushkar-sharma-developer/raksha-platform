import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, Copy, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';
import { sectionCopy } from '../i18n/sectionCopy';
import ComplaintReceipt from '../components/ComplaintReceipt';

const STATUS_CLASS = {
  'Pending Review': 'status-pending',
  'Under Investigation': 'status-review',
  'Filed with Portal': 'status-filed',
  Resolved: 'status-resolved'
};

export default function TrackCasePage() {
  const { language } = useLanguage();
  const c = (sectionCopy[language] || sectionCopy.en).track;
  const isHi = language === 'hi';

  const [searchParams] = useSearchParams();
  const [refId, setRefId] = useState(searchParams.get('ref') || '');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [caseData, setCaseData] = useState(null);
  const [copied, setCopied] = useState('');

  async function handleLookup(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/api/complaints/track', {
        method: 'POST',
        body: { refId: refId.trim().toUpperCase(), pin: pin.trim() }
      });
      setCaseData(data);
    } catch (err) {
      setCaseData(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleChecklistItem(key) {
    if (!caseData) return;
    const nextChecklist = {
      ...(caseData.takedownChecklist || {}),
      [key]: !caseData.takedownChecklist?.[key]
    };
    try {
      const res = await apiRequest(`/api/complaints/${caseData.refId}/checklist`, {
        method: 'PATCH',
        body: { pin: pin.trim(), checklist: nextChecklist }
      });
      setCaseData({
        ...caseData,
        takedownChecklist: res.takedownChecklist,
        stopNciiStatus: res.stopNciiStatus
      });
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleSelfDelete() {
    if (!caseData) return;
    if (
      !window.confirm(
        isHi
          ? `क्या आप केस ${caseData.refId} को स्थायी रूप से हटाना चाहते हैं?`
          : `Permanently delete case ${caseData.refId} and all records from R.A.K.S.H.A?`
      )
    ) {
      return;
    }
    try {
      await apiRequest(`/api/complaints/${caseData.refId}/self`, {
        method: 'DELETE',
        body: { pin: pin.trim() }
      });
      setCaseData(null);
      setRefId('');
      setPin('');
      alert(isHi ? 'आपका केस स्थायी रूप से हटा दिया गया है।' : 'Your case has been permanently erased from R.A.K.S.H.A.');
    } catch (err) {
      alert(err.message);
    }
  }

  function copyText(key, text) {
    navigator.clipboard?.writeText(text || '').then(() => {
      setCopied(key);
      setTimeout(() => setCopied(''), 1800);
    });
  }

  const checklistLabels = isHi
    ? [
        ['evidenceSaved', 'चैट/कॉल/प्रोफ़ाइल के स्क्रीनशॉट सुरक्षित किए गए'],
        ['stopNciiDone', 'StopNCII.org / TakeItDown हैश बनाया गया (यदि आवश्यक हो)'],
        ['platformReported', 'संबंधित प्लेटफॉर्म पर रिपोर्ट दर्ज की गई'],
        ['cyberPortalFiled', 'cybercrime.gov.in पर औपचारिक शिकायत दर्ज की गई'],
        ['helplineContacted', 'अत्यावश्यक स्थिति में 1930 / 181 / 112 पर कॉल किया गया']
      ]
    : [
        ['evidenceSaved', 'Saved chat, call log, or profile screenshots as proof'],
        ['stopNciiDone', 'Generated StopNCII.org / TakeItDown local hash (if image abuse)'],
        ['platformReported', 'Submitted platform abuse / impersonation takedown notice'],
        ['cyberPortalFiled', 'Filed formal report on cybercrime.gov.in'],
        ['helplineContacted', 'Called 1930 / 181 / 1098 / 112 if urgent or money involved']
      ];

  return (
    <div className="page-container">
      <section className="section" style={{ maxWidth: 800, margin: '0 auto' }}>
        <div className="section-head" style={{ textAlign: 'center', margin: '0 auto 28px' }}>
          <span className="eyebrow-dark">{c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p>{c.subtitle}</p>
        </div>

        <form className="card" style={{ maxWidth: 520, margin: '0 auto 28px' }} onSubmit={handleLookup}>
          {error && (
            <div className="alert-banner" style={{ marginBottom: 14, padding: '10px 12px' }}>
              {error}
            </div>
          )}
          <div className="form-grid" style={{ gap: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>{c.refLabel}</label>
              <input
                type="text"
                className="mono"
                value={refId}
                onChange={(e) => setRefId(e.target.value)}
                placeholder="CC-XXXXXX"
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>{c.pinLabel}</label>
              <input
                type="password"
                className="mono"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••••"
                required
              />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 14 }} disabled={loading}>
            <Search size={16} /> {loading ? (isHi ? 'जांच जारी...' : 'Checking...') : c.btn}
          </button>
        </form>

        {caseData && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700, color: 'var(--navy)' }}>
                    {caseData.refId}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {new Date(caseData.submittedAt).toLocaleString()}
                    {caseData.assignedAgent
                      ? ` · ${isHi ? 'नियुक्त एजेंट' : 'Assigned Agent'}: ${caseData.assignedAgent.name}`
                      : ` · ${isHi ? 'एजेंट समीक्षा की प्रतीक्षा' : 'Pending agent review'}`}
                  </div>
                </div>
                <span className={`status-pill ${STATUS_CLASS[caseData.status] || 'status-pending'}`}>
                  {caseData.status}
                </span>
              </div>

              <div style={{ background: '#F8FAFC', borderRadius: 10, padding: 14, fontSize: 13.5 }}>
                <div><strong>{isHi ? 'श्रेणी:' : 'Category:'}</strong> {caseData.incidentType}</div>
                <div><strong>{isHi ? 'प्लेटफॉर्म:' : 'Platform:'}</strong> {caseData.platform || '—'}</div>
                <div>
                  <strong>{isHi ? 'संपर्क सत्यापन:' : 'Contact Status:'}</strong>{' '}
                  {caseData.contactVerificationStatus === 'verified'
                    ? (isHi
                        ? `सत्यापित (${caseData.contactVerifiedBy === 'instagram' ? 'Instagram' : 'Email'})`
                        : `Verified via ${caseData.contactVerifiedBy === 'instagram' ? 'Instagram' : 'Email'}`)
                    : (isHi ? 'असत्यापित (Unverified)' : 'Unverified')}
                </div>
                <div>
                  <strong>{isHi ? 'पहचान:' : 'Identity Mode:'}</strong>{' '}
                  {caseData.anonymous ? (isHi ? 'गोपनीय (नाम छिपाया गया)' : 'Identity Hidden') : caseData.name || 'Named'}
                </div>
              </div>
            </div>

            {caseData.receipt && <ComplaintReceipt receipt={caseData.receipt} />}

            <div className="card">
              <h3 style={{ margin: '0 0 12px', color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckSquare size={18} /> {isHi ? 'कार्रवाई और टेकडाउन चेकलिस्ट' : 'Action & Takedown Checklist'}
              </h3>
              <div style={{ display: 'grid', gap: 8 }}>
                {checklistLabels.map(([key, label]) => (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      cursor: 'pointer',
                      fontSize: 13.5
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(caseData.takedownChecklist?.[key])}
                      onChange={() => toggleChecklistItem(key)}
                      style={{ width: 17, height: 17, accentColor: 'var(--teal)' }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 style={{ margin: '0 0 12px', color: 'var(--navy)' }}>
                {isHi ? 'एजेंट और सिस्टम अपडेट' : 'Agent & Triage Updates'}
              </h3>
              {(caseData.notes || []).length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                  {isHi ? 'अभी कोई अपडेट नहीं है।' : 'No updates yet.'}
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {caseData.notes.map((n, i) => (
                    <div key={i} style={{ background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 8, padding: 12, fontSize: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <strong style={{ color: 'var(--navy)' }}>{n.authorName}</strong>
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <div>{n.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {caseData.automation?.portalPacket?.part1IncidentDetails && (
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0, color: 'var(--navy)' }}>
                    {isHi ? 'Cyber Crime Portal पैकेट' : 'Saved Cyber Crime Portal Packet'}
                  </h3>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() =>
                      copyText(
                        'packet',
                        `${caseData.automation.portalPacket.part1IncidentDetails}\n\n${caseData.automation.portalPacket.part2SuspectDetails}`
                      )
                    }
                  >
                    <Copy size={14} /> {copied === 'packet' ? 'Copied!' : 'Copy Packet'}
                  </button>
                </div>
                <pre style={{ background: '#F8FAFC', borderRadius: 8, padding: 12, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, margin: 0 }}>
                  {caseData.automation.portalPacket.part1IncidentDetails}
                </pre>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-danger-soft" onClick={handleSelfDelete}>
                <Trash2 size={15} /> {c.deleteBtn}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
