import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../i18n/LanguageContext';
import ComplaintReceipt from '../components/ComplaintReceipt';

const STATUS_CLASS = {
  'Pending Review': 'status-pending',
  'Under Investigation': 'status-review',
  'Filed with Portal': 'status-filed',
  Resolved: 'status-resolved'
};

export default function DashboardPage({ user, onOpenAuth, onAccountDeleted }) {
  const { language } = useLanguage();
  const isHi = language === 'hi';

  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [receiptError, setReceiptError] = useState('');

  useEffect(() => {
    if (!user?.authenticated) return;
    setLoading(true);
    apiRequest('/api/complaints/mine')
      .then((list) => setCases(Array.isArray(list) ? list : []))
      .catch(() => setCases([]))
      .finally(() => setLoading(false));
  }, [user?.authenticated]);

  async function handleDeleteAccount() {
    if (
      !window.confirm(
        isHi
          ? 'क्या आप अपना R.A.K.S.H.A अकाउंट और इससे जुड़े सभी केस स्थायी रूप से हटाना चाहते हैं? यह वापस नहीं आएगा।'
          : 'Permanently delete your R.A.K.S.H.A account AND all cases linked to this account? This cannot be undone.'
      )
    ) {
      return;
    }
    try {
      await apiRequest('/api/auth/me', { method: 'DELETE' });
      onAccountDeleted();
      alert(isHi ? 'आपका अकाउंट और डेटा स्थायी रूप से हटा दिया गया है।' : 'Your account and linked records have been permanently deleted.');
    } catch (err) {
      alert(err.message);
    }
  }

  if (!user?.authenticated) {
    return (
      <div className="page-container">
        <div
          className="card"
          style={{ maxWidth: 480, margin: '60px auto', textAlign: 'center', padding: '38px 28px' }}
        >
          <h2 style={{ color: 'var(--navy)', margin: '0 0 8px' }}>
            {isHi ? 'अपना डैशबोर्ड देखने के लिए लॉगिन करें' : 'Log in to view your account dashboard'}
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13.5, margin: '0 0 20px' }}>
            {isHi
              ? 'बिना अकाउंट के शिकायत की थी? तो अपनी Reference ID और 6-अंकों के PIN से Track Case पेज पर देखें।'
              : 'Filed without an account? Use your Reference ID + 6-digit PIN on the Track Case page instead.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => onOpenAuth('login')}>
              {isHi ? 'लॉगिन / साइन अप' : 'Log in / Sign up'}
            </button>
            <Link className="btn btn-outline" to="/track">
              {isHi ? 'Ref ID + PIN से ट्रैक करें' : 'Track with Ref ID + PIN'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <section className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14, marginBottom: 26 }}>
          <div>
            <span className="eyebrow-dark">{isHi ? 'स्वागत है' : 'Welcome back'}</span>
            <h1 style={{ margin: '0 0 6px', color: 'var(--navy)' }}>
              {isHi ? `नमस्ते, ${user.name}` : `Welcome, ${user.name}`}
            </h1>
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>
              {isHi
                ? `${user.email} से लॉगिन · अपने अकाउंट से जुड़ी सभी शिकायतें यहाँ देखें।`
                : `Signed in as ${user.email} · View every complaint linked to your account.`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link className="btn btn-primary" to="/file">
              {isHi ? '+ नई शिकायत दर्ज करें' : '+ New Complaint'}
            </Link>
            <button type="button" className="btn btn-danger-soft" onClick={handleDeleteAccount}>
              <Trash2 size={15} /> {isHi ? 'मेरा अकाउंट और डेटा हटाएं' : 'Delete My Account & Data'}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            {isHi ? 'आपकी शिकायतें लोड हो रही हैं...' : 'Loading your complaints...'}
          </div>
        ) : cases.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
            <p style={{ margin: '0 0 14px' }}>
              {isHi ? 'इस अकाउंट से अभी कोई शिकायत नहीं जुड़ी है।' : "You haven't linked any complaints to this account yet."}
            </p>
            <Link className="btn btn-primary" to="/file">
              {isHi ? 'गोपनीय शिकायत दर्ज करें' : 'File a Confidential Complaint'}
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {cases.map((c) => (
              <div className="card card-hover" key={c.refId}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div>
                    <strong className="mono" style={{ color: 'var(--navy)', fontSize: 16 }}>
                      {c.refId}
                    </strong>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)', marginLeft: 10 }}>
                      {new Date(c.submittedAt).toLocaleString()}
                    </span>
                  </div>
                  <span className={`status-pill ${STATUS_CLASS[c.status] || 'status-pending'}`}>{c.status}</span>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '6px 12px', fontSize: 12.5 }}
                    onClick={async () => {
                      setReceiptError('');
                      if (c.receipt) {
                        setActiveReceipt(c.receipt);
                        return;
                      }
                      try {
                        const r = await apiRequest(`/api/complaints/${c.refId}/receipt`);
                        setActiveReceipt(r);
                      } catch (err) {
                        setReceiptError(err.message);
                      }
                    }}
                  >
                    <FileText size={14} /> {isHi ? 'पावती / PDF डाउनलोड करें' : 'View Acknowledgement / PDF'}
                  </button>
                </div>

                <div style={{ background: '#F6F7F9', borderRadius: 10, padding: 14, fontSize: 13.5 }}>
                  <div><strong>{isHi ? 'श्रेणी:' : 'Category:'}</strong> {c.incidentType}</div>
                  <div><strong>{isHi ? 'प्लेटफॉर्म:' : 'Platform:'}</strong> {c.platform || '—'}</div>
                  <div>
                    <strong>{isHi ? 'गोपनीयता:' : 'Privacy:'}</strong>{' '}
                    {c.anonymous
                      ? (isHi ? 'पहचान गुप्त रखी गई है' : 'Identity hidden')
                      : c.name || (isHi ? 'नाम सहित' : 'Named')}
                  </div>
                  <div><strong>{isHi ? 'विवरण:' : 'Summary:'}</strong> {c.description}</div>
                  {c.assignedAgent && (
                    <div style={{ marginTop: 6, color: 'var(--teal-dark)' }}>
                      <strong>{isHi ? 'नियुक्त एजेंट:' : 'Assigned Agent:'}</strong> {c.assignedAgent.name} ({c.assignedAgent.role})
                    </div>
                  )}
                </div>

                {c.notes?.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <strong style={{ fontSize: 12.5, color: 'var(--navy)' }}>
                      {isHi ? 'नवीनतम अपडेट:' : 'Latest Updates:'}
                    </strong>
                    {c.notes.slice(-2).map((n, idx) => (
                      <div key={idx} style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                        • <strong>{n.authorName}:</strong> {n.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {receiptError && (
        <div className="alert-banner" style={{ marginTop: 14 }}>
          {receiptError}
        </div>
      )}

      {activeReceipt && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt ${activeReceipt.refId}`}
          onClick={(e) => e.target === e.currentTarget && setActiveReceipt(null)}
        >
          <div className="modal-box" style={{ width: 820 }}>
            <button type="button" className="modal-close" aria-label="Close receipt" onClick={() => setActiveReceipt(null)}>
              ✕
            </button>
            <ComplaintReceipt receipt={activeReceipt} compactActionBar />
          </div>
        </div>
      )}
    </div>
  );
}
