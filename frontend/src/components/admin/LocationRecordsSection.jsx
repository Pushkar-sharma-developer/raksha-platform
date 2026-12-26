import React, { useState } from 'react';
import { Eye, Lock, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';

export default function LocationRecordsSection({ onAuditUpdated }) {
  const [purpose, setPurpose] = useState('Regional Helpline & Language Planning');
  const [records, setRecords] = useState([]);
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleReveal(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const list = await apiRequest(`/api/analytics/locations?purpose=${encodeURIComponent(purpose.trim())}`);
      setRecords(Array.isArray(list) ? list : []);
      setUnlocked(true);
      onAuditUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function purgeExpired() {
    try {
      const res = await apiRequest('/api/analytics/locations/expired', { method: 'DELETE' });
      alert(`Removed ${res.deleted} expired location record(s).`);
      if (unlocked) handleReveal({ preventDefault: () => {} });
      onAuditUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function wipeAll() {
    const pw = window.prompt('Enter Admin Password to clear ALL consented location records:');
    if (!pw) return;
    try {
      const res = await apiRequest('/api/analytics/locations/all', {
        method: 'DELETE',
        body: { password: pw }
      });
      setRecords([]);
      alert(`Cleared ${res.deleted} location record(s).`);
      onAuditUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="safety-banner" style={{ marginBottom: 0 }}>
        <Lock size={19} style={{ flex: 'none', marginTop: 2 }} />
        <div>
          <strong>Restricted Access &amp; Purpose Gate:</strong> Precise GPS coordinates are collected strictly on opt-in consent, automatically expire after the retention limit (default 30 days), and every view is logged in the Audit Trail.
        </div>
      </div>

      {error && <div className="alert-banner">{error}</div>}

      <form className="admin-card" onSubmit={handleReveal}>
        <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Justified Access Verification</h3>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 280px', marginBottom: 0 }}>
            <label>Legitimate Purpose (recorded in Audit Log)</label>
            <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Eye size={15} /> {loading ? 'Loading...' : unlocked ? 'Reload Records' : 'Reveal Consented Records'}
          </button>
          <button type="button" className="btn btn-outline" onClick={purgeExpired}>
            Purge Expired
          </button>
          <button type="button" className="btn btn-danger-soft" onClick={wipeAll}>
            <Trash2 size={14} /> Wipe All Locations
          </button>
        </div>
      </form>

      {unlocked && (
        <div className="table-wrap">
          {records.length === 0 ? (
            <div style={{ padding: 36, textAlign: 'center', color: 'var(--adm-muted)' }}>
              No active consented location records stored.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Consented Coordinates</th>
                  <th>Accuracy</th>
                  <th>Stated Purpose</th>
                  <th>Captured</th>
                  <th>Auto-Expires</th>
                </tr>
              </thead>
              <tbody>
                {records.map((l, idx) => (
                  <tr key={l._id || idx}>
                    <td>
                      <a href={`https://www.google.com/maps?q=${l.latitude},${l.longitude}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
                        {Number(l.latitude).toFixed(4)}, {Number(l.longitude).toFixed(4)}
                      </a>
                    </td>
                    <td>±{Math.round(l.accuracy || 0)}m</td>
                    <td>{l.purpose || 'Regional Support Mapping'}</td>
                    <td>{new Date(l.createdAt).toLocaleString()}</td>
                    <td>{l.expiresAt ? new Date(l.expiresAt).toLocaleDateString() : '30d'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
