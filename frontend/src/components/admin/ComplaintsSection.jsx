import React, { useEffect, useState } from 'react';
import { Download, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadTextFile } from '../../lib/security';
import CaseDetailModal from '../CaseDetailModal';

const STATUS_CLASS = {
  'Pending Review': 'status-pending',
  'Under Investigation': 'status-review',
  'Filed with Portal': 'status-filed',
  Resolved: 'status-resolved'
};

export default function ComplaintsSection({ agents, onStatsDirty }) {
  const [cases, setCases] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [incidentFilter, setIncidentFilter] = useState('');
  const [minorOnly, setMinorOnly] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [selectedCase, setSelectedCase] = useState(null);
  const [archives, setArchives] = useState([]);

  // Protected Purge Modal state
  const [purgeModal, setPurgeModal] = useState(null); // null | 'unreviewed' | 'all'
  const [purgePassword, setPurgePassword] = useState('');
  const [purgeConfirm, setPurgeConfirm] = useState('');
  const [purgeReason, setPurgeReason] = useState('');
  const [purgeError, setPurgeError] = useState('');
  const [purging, setPurging] = useState(false);

  async function fetchCases(targetPage = page) {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ page: String(targetPage), limit: '15' });
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (priorityFilter) qs.set('priority', priorityFilter);
      if (incidentFilter) qs.set('incidentType', incidentFilter);
      if (minorOnly) qs.set('isMinor', 'true');
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);

      const res = await apiRequest(`/api/complaints?${qs.toString()}`);
      setCases(Array.isArray(res.complaints) ? res.complaints : []);
      setTotalCount(res.totalCount || 0);
      setPage(res.page || 1);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function loadArchives() {
    apiRequest('/api/admin/archives')
      .then((list) => setArchives(Array.isArray(list) ? list : []))
      .catch(() => {});
  }

  useEffect(() => {
    fetchCases(1);
    loadArchives();
  }, [statusFilter, priorityFilter, incidentFilter, minorOnly, dateFrom, dateTo]);

  async function handleAssign(refId, agentId) {
    try {
      await apiRequest(`/api/complaints/${refId}/assign`, {
        method: 'PATCH',
        body: { agentId: agentId || null }
      });
      fetchCases(page);
      onStatsDirty?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleStatusChange(refId, status) {
    try {
      await apiRequest(`/api/complaints/${refId}/status`, {
        method: 'PATCH',
        body: { status }
      });
      setCases((prev) => prev.map((c) => (c.refId === refId ? { ...c, status } : c)));
      onStatsDirty?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRedactedExport() {
    try {
      const data = await apiRequest('/api/complaints/export');
      downloadTextFile(`RAKSHA-redacted-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
      onStatsDirty?.();
    } catch (err) {
      setError(err.message);
    }
  }

  async function executePurge(e) {
    e.preventDefault();
    setPurgeError('');
    setPurging(true);
    try {
      const endpoint = purgeModal === 'all' ? '/api/complaints/purge-all' : '/api/complaints/purge-unreviewed';
      const res = await apiRequest(endpoint, {
        method: 'DELETE',
        body: {
          password: purgePassword,
          confirmationText: purgeConfirm.trim(),
          reason: purgeReason.trim()
        }
      });
      setPurgeModal(null);
      setPurgePassword('');
      setPurgeConfirm('');
      setPurgeReason('');
      fetchCases(1);
      loadArchives();
      onStatsDirty?.();
      alert(`Archived snapshot & safely deleted ${res.deleted} case(s).`);
    } catch (err) {
      setPurgeError(err.message);
    } finally {
      setPurging(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {error && <div className="alert-banner">{error}</div>}

      <div className="admin-card">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchCases(1);
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
        >
          <div className="field" style={{ flex: '1 1 200px', marginBottom: 0 }}>
            <label>Search Reference ID / Platform</label>
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="CC-XXXXXX or Instagram..." />
          </div>

          <div className="field" style={{ minWidth: 140, marginBottom: 0 }}>
            <label>Status</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option>Pending Review</option>
              <option>Under Investigation</option>
              <option>Filed with Portal</option>
              <option>Resolved</option>
            </select>
          </div>

          <div className="field" style={{ minWidth: 130, marginBottom: 0 }}>
            <label>Priority</label>
            <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All Priorities</option>
              <option>Critical</option>
              <option>High</option>
              <option>Standard</option>
            </select>
          </div>

          <div className="field" style={{ minWidth: 160, marginBottom: 0 }}>
            <label>Incident Type</label>
            <select value={incidentFilter} onChange={(e) => setIncidentFilter(e.target.value)}>
              <option value="">All Categories</option>
              <option>Blackmail / sextortion</option>
              <option>Morphed or leaked images</option>
              <option>Online harassment</option>
              <option>Stalking</option>
              <option>Cyberbullying</option>
              <option>Impersonation / fake profile</option>
              <option>Account hacked / fraud</option>
            </select>
          </div>

          <div className="field" style={{ minWidth: 135, marginBottom: 0 }}>
            <label>From</label>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="field" style={{ minWidth: 135, marginBottom: 0 }}>
            <label>To</label>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, paddingBottom: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={minorOnly} onChange={(e) => setMinorOnly(e.target.checked)} />
            <span>Under-18 Only</span>
          </label>

          <button type="submit" className="btn btn-primary" style={{ padding: '10px 14px' }}>
            <Search size={14} /> Search
          </button>
        </form>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span style={{ fontSize: 13, color: 'var(--adm-muted)' }}>
          Showing {cases.length} of {totalCount} complaint(s) · Anonymous personal details remain masked.
        </span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" style={{ padding: '7px 12px', fontSize: 12 }} onClick={handleRedactedExport}>
            <Download size={14} /> Redacted Export
          </button>
          <button
            type="button"
            className="btn btn-danger-soft"
            style={{ padding: '7px 12px', fontSize: 12 }}
            onClick={() => {
              setPurgeError('');
              setPurgeModal('unreviewed');
            }}
          >
            <Trash2 size={14} /> Purge Unreviewed
          </button>
          <button
            type="button"
            className="btn btn-danger"
            style={{ padding: '7px 12px', fontSize: 12 }}
            onClick={() => {
              setPurgeError('');
              setPurgeModal('all');
            }}
          >
            <ShieldAlert size={14} /> Purge All Cases
          </button>
        </div>
      </div>

      <div className="table-wrap">
        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--adm-muted)' }}>Loading complaints...</div>
        ) : cases.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--adm-muted)' }}>No complaints match your filters.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Priority &amp; Safeguard</th>
                <th>Category</th>
                <th>Platform</th>
                <th>Reporter</th>
                <th>Status</th>
                <th>Assigned Agent</th>
                <th>Submitted</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const prio = c.automation?.priorityLevel || 'Standard';
                const needsReview = c.safeguards?.requiresHumanReview && !c.safeguards?.humanReviewedAt;
                return (
                  <tr key={c.refId}>
                    <td className="ref">{c.refId}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <span className={`status-pill priority-${prio.toLowerCase()}`}>{prio}</span>
                        {c.isMinor && <span className="status-pill priority-critical">U-18</span>}
                        {c.preferFemaleAgent && <span className="status-pill" style={{ background: '#F3E8FF', color: '#6B21A8' }}>Female Agent Req</span>}
                        {needsReview && <span className="status-pill status-pending">Needs Review</span>}
                      </div>
                    </td>
                    <td>{c.incidentType}</td>
                    <td>{c.platform || '—'}</td>
                    <td>
                      {c.anonymous ? (
                        <span className="badge-anon">Anonymous Masked</span>
                      ) : (
                        c.name || c.submittedByUserId?.email || 'Named'
                      )}
                    </td>
                    <td>
                      <select
                        aria-label={`Status for ${c.refId}`}
                        value={c.status}
                        onChange={(e) => handleStatusChange(c.refId, e.target.value)}
                      >
                        <option>Pending Review</option>
                        <option>Under Investigation</option>
                        <option>Filed with Portal</option>
                        <option>Resolved</option>
                      </select>
                    </td>
                    <td>
                      <select
                        aria-label={`Assign agent for ${c.refId}`}
                        value={c.assignedAgentId?._id || ''}
                        onChange={(e) => handleAssign(c.refId, e.target.value)}
                      >
                        <option value="">— Unassigned —</option>
                        {agents
                          .filter((a) => !a.isLeadership)
                          .map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.name}
                              {a.gender === 'female' ? ' (Female)' : ''}
                              {a.active === false ? ' (inactive)' : ''}
                            </option>
                          ))}
                      </select>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(c.submittedAt).toLocaleDateString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '6px 11px', fontSize: 12 }}
                        onClick={() => setSelectedCase(c)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => fetchCases(page - 1)}>
            Previous
          </button>
          <span style={{ fontSize: 13 }}>
            Page {page} of {totalPages}
          </span>
          <button type="button" className="btn btn-outline" disabled={page >= totalPages} onClick={() => fetchCases(page + 1)}>
            Next
          </button>
        </div>
      )}

      {archives.length > 0 && (
        <div className="admin-card">
          <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>Recent Pre-Purge Recovery Archive Snapshots</h3>
          <div style={{ display: 'grid', gap: 6, fontSize: 12.5 }}>
            {archives.slice(0, 5).map((a) => (
              <div key={a._id} style={{ color: 'var(--adm-muted)' }}>
                • <strong>{a.type}</strong> — {a.deletedCount} redacted record(s) archived by {a.performedBy} on{' '}
                {new Date(a.createdAt).toLocaleString()} (Reason: {a.reason})
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedCase && (
        <CaseDetailModal
          complaint={selectedCase}
          role="admin"
          onClose={() => setSelectedCase(null)}
          onUpdated={(updated) => {
            setSelectedCase(updated);
            setCases((prev) => prev.map((x) => (x.refId === updated.refId ? updated : x)));
            onStatsDirty?.();
          }}
        />
      )}

      {purgeModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setPurgeModal(null)}>
          <div className="modal-box" style={{ width: 470 }}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setPurgeModal(null)}>
              ✕
            </button>
            <h2 style={{ margin: '0 0 6px', color: 'var(--alert)' }}>
              {purgeModal === 'all' ? 'Confirm Full Case Purge' : 'Confirm Unreviewed Case Purge'}
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 14px' }}>
              A redacted recovery snapshot will be saved for 30 days and this operation will be permanently recorded in the Audit Log.
            </p>
            {purgeError && <div className="alert-banner" style={{ marginBottom: 12, padding: '8px 10px' }}>{purgeError}</div>}
            <form onSubmit={executePurge}>
              <div className="field">
                <label>Re-enter Admin Password</label>
                <input type="password" value={purgePassword} onChange={(e) => setPurgePassword(e.target.value)} required />
              </div>
              <div className="field">
                <label>
                  Type exact confirmation:{' '}
                  <span className="mono">{purgeModal === 'all' ? 'DELETE_ALL_CASES' : 'PURGE_UNREVIEWED'}</span>
                </label>
                <input
                  type="text"
                  className="mono"
                  value={purgeConfirm}
                  onChange={(e) => setPurgeConfirm(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Audit Reason (required)</label>
                <input
                  type="text"
                  value={purgeReason}
                  onChange={(e) => setPurgeReason(e.target.value)}
                  placeholder="e.g. Clearing test submissions before launch"
                  required
                />
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-outline" onClick={() => setPurgeModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-danger" disabled={purging}>
                  {purging ? 'Processing...' : 'Confirm & Archive Purge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
