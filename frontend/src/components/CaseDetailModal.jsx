import React, { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import ComplaintReceipt from './ComplaintReceipt';

const STATUS_OPTIONS = ['Pending Review', 'Under Investigation', 'Filed with Portal', 'Resolved'];

export default function CaseDetailModal({ complaint, role, onClose, onUpdated }) {
  const [status, setStatus] = useState(complaint?.status || 'Pending Review');
  const [noteText, setNoteText] = useState('');
  const [visibleToUser, setVisibleToUser] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [receiptData, setReceiptData] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);

  useEffect(() => {
    setReceiptData(null);
    if (!complaint?.refId) return;
    setStatus(complaint.status || 'Pending Review');
    apiRequest(`/api/complaints/${complaint.refId}/review-access`, { method: 'POST' })
      .then((res) => {
        if (res.safeguards) {
          onUpdated({ ...complaint, safeguards: res.safeguards });
        }
      })
      .catch(() => {});
  }, [complaint?.refId]);

  if (!complaint) return null;

  function copyText(key, text) {
    navigator.clipboard?.writeText(text || '').then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    });
  }

  async function handleStatusSave() {
    setError('');
    setSaving(true);
    try {
      const res = await apiRequest(`/api/complaints/${complaint.refId}/status`, {
        method: 'PATCH',
        body: { status, note: noteText.trim() || undefined }
      });
      setNoteText('');
      onUpdated({ ...complaint, status: res.status, notes: res.notes, safeguards: res.safeguards || complaint.safeguards });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote() {
    if (!noteText.trim()) return;
    setError('');
    setSaving(true);
    try {
      const res = await apiRequest(`/api/complaints/${complaint.refId}/notes`, {
        method: 'PATCH',
        body: { message: noteText.trim(), visibleToUser }
      });
      setNoteText('');
      onUpdated({ ...complaint, notes: res.notes, safeguards: res.safeguards || complaint.safeguards });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleReceipt() {
    if (receiptData) {
      setReceiptData(null);
      return;
    }
    setError('');
    setReceiptLoading(true);
    try {
      const r = await apiRequest(`/api/complaints/${complaint.refId}/receipt`);
      setReceiptData(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setReceiptLoading(false);
    }
  }

  const packet = complaint.automation?.portalPacket || {};
  const priority = complaint.automation?.priorityLevel || 'Standard';

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={`Case ${complaint.refId} details`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box" style={{ width: receiptData ? 820 : 690 }}>
        <button type="button" className="modal-close" aria-label="Close case details" onClick={onClose}>
          ✕
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
          <h2 style={{ margin: 0, color: 'var(--navy)' }} className="mono">
            {complaint.refId}
          </h2>
          <span className={`status-pill priority-${priority.toLowerCase()}`}>
            {priority} ({complaint.automation?.riskScore ?? 50}/100)
          </span>
          {complaint.isMinor && <span className="status-pill priority-critical">Under 18 · POCSO Safeguard</span>}
          {complaint.anonymous && <span className="badge-anon">Anonymous Protected</span>}
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={handleToggleReceipt}
            disabled={receiptLoading}
          >
            {receiptLoading ? 'Loading Receipt...' : receiptData ? 'Hide Acknowledgement PDF' : 'View Acknowledgement PDF'}
          </button>
        </div>

        {receiptData && (
          <div style={{ marginBottom: 16 }}>
            <ComplaintReceipt receipt={receiptData} compactActionBar />
          </div>
        )}

        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '0 0 16px' }}>
          Support Mode: <strong>{complaint.assistanceMode === 'guided_self_filing' ? 'Guided Self-Filing' : 'Agent-Assisted Support'}</strong>
          {' · '}Language: <strong>{(complaint.preferredLanguage || 'en').toUpperCase()}</strong>
          {complaint.preferFemaleAgent && ' · Female Agent Requested'}
          {complaint.safeguards?.humanReviewedBy && ` · Reviewed by ${complaint.safeguards.humanReviewedBy}`}
        </p>

        {error && (
          <div className="alert-banner" style={{ marginBottom: 14, padding: '10px 12px' }}>
            {error}
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '12px 0', marginBottom: 16 }}>
          {[
            ['Reporter Identity', complaint.anonymous ? 'Hidden (Name Masked)' : complaint.name || 'Not specified'],
            ['Victim City / State', complaint.anonymous ? 'Hidden' : complaint.victimCityState || 'Not provided'],
            ['Contact Source', `${(complaint.contactType || 'phone').toUpperCase()}: ${complaint.contact || '—'}`],
            [
              'Contact Status',
              complaint.contactVerificationStatus === 'verified'
                ? `Verified via ${complaint.contactVerifiedBy === 'instagram' ? 'Instagram' : 'Email'}${
                    complaint.verifiedContactValue ? ` (${complaint.verifiedContactValue})` : ''
                  }`
                : 'Unverified'
            ],
            ['Registered Email', complaint.anonymous ? 'Masked for Privacy' : complaint.submittedByUserId?.email || '—'],
            ['Incident Type', complaint.incidentType],
            ['Platform', complaint.platform || '—'],
            ['Suspect ID / Number', complaint.suspectInfo?.identifier || complaint.suspectInfo?.handle || '—'],
            ['Suspect Profile Link', complaint.suspectInfo?.profileUrl || 'Not provided'],
            [
              'Suspect Match Answer',
              complaint.suspectInfo?.profileConfirmed === 'yes'
                ? 'Yes'
                : complaint.suspectInfo?.profileConfirmed === 'no'
                ? 'No'
                : complaint.suspectInfo?.profileConfirmed === 'not_sure'
                ? 'Not sure'
                : 'Not answered'
            ],
            ['Suspect Real Name', complaint.suspectInfo?.realName || "I don't know"],
            ['Account Deleted / Blocked', complaint.suspectInfo?.accountDeletedOrBlocked ? 'Yes (old proof provided)' : 'No'],
            ['Suspect Other Details', complaint.suspectInfo?.otherDetails || '—'],
            ['Urgency / Date', `${complaint.urgency || '—'} · ${complaint.incidentDate || 'Not set'}`],
            ['Description', complaint.description]
          ].map(([k, v]) => (
            <div
              key={k}
              style={{
                display: 'grid',
                gridTemplateColumns: '150px 1fr',
                gap: 10,
                padding: '7px 0',
                fontSize: 13
              }}
            >
              <div style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{k}</div>
              <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{v}</div>
            </div>
          ))}
        </div>

        {packet.part1IncidentDetails && (
          <div style={{ background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 10, padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 13, color: 'var(--navy)' }}>Auto-Generated Cyber Crime Portal Guidance</strong>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                onClick={() => copyText('packet', `${packet.recommendedTrack}\n\n${packet.part1IncidentDetails}\n\n${packet.part2SuspectDetails}`)}
              >
                {copiedKey === 'packet' ? 'Copied!' : 'Copy Packet'}
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--teal-dark)', fontWeight: 600, marginBottom: 6 }}>
              Track: {packet.recommendedTrack}
            </div>
            <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 12.5, color: 'var(--text)' }}>
              {packet.part1IncidentDetails}
            </pre>
          </div>
        )}

        {complaint.proofScreenshots?.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <strong style={{ fontSize: 13, color: 'var(--navy)', display: 'block', marginBottom: 8 }}>
              Proof Screenshots ({complaint.proofScreenshots.length})
            </strong>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {complaint.proofScreenshots.map((item, idx) => (
                <a
                  key={idx}
                  href={item.dataUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'block', width: 110, height: 110, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)' }}
                >
                  <img src={item.dataUrl} alt={item.label || `Proof ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </a>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <strong style={{ fontSize: 13, color: 'var(--navy)', display: 'block', marginBottom: 8 }}>
            Case Updates &amp; Agent Notes
          </strong>
          {(complaint.notes || []).length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No notes yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {complaint.notes.map((n, i) => (
                <div key={i} style={{ background: '#F8FAFC', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 12px', fontSize: 12.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <strong style={{ color: 'var(--navy)' }}>{n.authorName}</strong>
                    <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                      {n.visibleToUser === false ? 'Internal only · ' : 'Visible to survivor · '}
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div>{n.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ background: '#F1F6F5', border: '1px solid #CBE4E1', borderRadius: 10, padding: 14 }}>
          <div className="form-grid" style={{ gap: 12, marginBottom: 10 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Update Status ({role})</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0, display: 'flex', alignItems: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={visibleToUser}
                  onChange={(e) => setVisibleToUser(e.target.checked)}
                  style={{ width: 16, height: 16 }}
                />
                <span>Show note to survivor on Track/Dashboard</span>
              </label>
            </div>
          </div>
          <div className="field" style={{ marginBottom: 10 }}>
            <label>Add Guidance / Action Note (required to resolve urgent/minor cases)</label>
            <textarea
              rows={2}
              style={{ minHeight: 65 }}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="e.g. Verified StopNCII steps and shared portal filing guidance..."
            />
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline" onClick={handleAddNote} disabled={saving || !noteText.trim()}>
              Add Note Only
            </button>
            <button type="button" className="btn btn-primary" onClick={handleStatusSave} disabled={saving}>
              {saving ? 'Saving...' : 'Save Status & Notify'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
