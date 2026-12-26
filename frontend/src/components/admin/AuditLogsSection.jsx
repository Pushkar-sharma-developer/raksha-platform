import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';

export default function AuditLogsSection({ refreshSignal }) {
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadLogs(targetPage = 1) {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ page: String(targetPage), limit: '25' });
      if (actionFilter) qs.set('action', actionFilter);
      if (actorFilter) qs.set('actorRole', actorFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest(`/api/admin/audit-logs?${qs.toString()}`);
      setLogs(Array.isArray(res.logs) ? res.logs : []);
      setPage(res.page || 1);
      setTotalPages(res.totalPages || 1);
      setTotalCount(res.totalCount || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs(1);
  }, [actionFilter, actorFilter, refreshSignal]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {error && <div className="alert-banner">{error}</div>}

      <form
        className="admin-card"
        onSubmit={(e) => {
          e.preventDefault();
          loadLogs(1);
        }}
        style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
      >
        <div className="field" style={{ flex: '1 1 200px', marginBottom: 0 }}>
          <label>Search Actor, Target or Summary</label>
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="CC-XXXXXX, agent name..." />
        </div>
        <div className="field" style={{ minWidth: 160, marginBottom: 0 }}>
          <label>Actor Role</label>
          <select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)}>
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="agent">Agent</option>
            <option value="user">Survivor</option>
          </select>
        </div>
        <div className="field" style={{ minWidth: 190, marginBottom: 0 }}>
          <label>Action Type</label>
          <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="">All Actions</option>
            <option>ADMIN_LOGIN_SUCCESS</option>
            <option>ADMIN_LOGIN_FAILED</option>
            <option>ADMIN_LOGOUT</option>
            <option>CASE_VIEWED_DETAIL</option>
            <option>CASE_ASSIGNED</option>
            <option>CASE_STATUS_UPDATED</option>
            <option>CASE_EXPORTED</option>
            <option>PURGE_UNREVIEWED</option>
            <option>PURGE_ALL</option>
            <option>AGENT_CREATED</option>
            <option>AGENT_UPDATED</option>
            <option>PARTNER_CREATED</option>
            <option>LOCATION_RECORDS_ACCESSED</option>
            <option>SETTINGS_UPDATED</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary">
          <Search size={14} /> Filter
        </button>
      </form>

      <div style={{ fontSize: 13, color: 'var(--adm-muted)' }}>
        {totalCount} audit record(s) · Passwords, OTPs, tokens, and intimate content are never logged.
      </div>

      <div className="table-wrap">
        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--adm-muted)' }}>Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--adm-muted)' }}>No audit entries match your filters.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l, idx) => (
                <tr key={l._id || idx}>
                  <td style={{ whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString()}</td>
                  <td>
                    <strong>{l.actorName}</strong>{' '}
                    <span style={{ fontSize: 11, color: 'var(--adm-muted)' }}>({l.actorRole})</span>
                  </td>
                  <td className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-accent)' }}>
                    {l.action}
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>{l.targetId || '—'}</td>
                  <td>{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <button type="button" className="btn btn-outline" disabled={page <= 1} onClick={() => loadLogs(page - 1)}>
            Previous
          </button>
          <span style={{ fontSize: 13 }}>
            Page {page} of {totalPages}
          </span>
          <button type="button" className="btn btn-outline" disabled={page >= totalPages} onClick={() => loadLogs(page + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
