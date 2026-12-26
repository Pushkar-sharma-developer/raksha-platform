import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';

export default function AnalyticsSection() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest(`/api/analytics/visits?days=${days}`)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [days]);

  if (loading) return <div className="admin-skeleton" style={{ height: 220 }} />;
  if (error) return <div className="alert-banner">{error}</div>;
  if (!data) return null;

  const trend = data.dailyTrend || [];
  const maxDay = Math.max(1, ...trend.map((d) => d.count));
  const maxPage = Math.max(1, ...(data.topPages || []).map((p) => p.count));

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span style={{ fontSize: 13, color: 'var(--adm-muted)' }}>
          All visitor analytics are privacy-minimized: raw IPs and emails are never recorded or exposed.
        </span>
        <select
          aria-label="Analytics range"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid var(--adm-border)', background: 'var(--adm-surface)', color: 'var(--adm-text)' }}
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>

      <div className="grid-2">
        <div className="admin-kpi">
          <div className="admin-kpi-label">Total Page Visits ({days}d)</div>
          <div className="admin-kpi-val">{data.totalVisits}</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label">Unique Anonymized Visitors</div>
          <div className="admin-kpi-val">{data.uniqueVisitors}</div>
        </div>
      </div>

      <div className="admin-card">
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Traffic Trend ({days} days)</h3>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 140 }}>
          {trend.map((d) => {
            const pct = Math.round((d.count / maxDay) * 100);
            return (
              <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 4 }}>
                <span style={{ fontSize: 10, color: 'var(--adm-muted)' }}>{d.count > 0 ? d.count : ''}</span>
                <div style={{ width: '100%', maxWidth: 24, height: `${Math.max(4, pct)}%`, background: d.count > 0 ? 'var(--adm-accent)' : 'var(--adm-border)', borderRadius: '4px 4px 0 0' }} />
                <span style={{ fontSize: 9.5, color: 'var(--adm-muted)' }}>{d.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid-2">
        <div className="admin-card">
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Top Pages</h3>
          {data.topPages?.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--adm-muted)', fontSize: 13 }}>No page visit records yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {data.topPages.map((p) => (
                <div key={p.path}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                    <span className="mono">{p.path}</span>
                    <strong>{p.count}</strong>
                  </div>
                  <div style={{ height: 7, background: 'var(--adm-surface-alt)', borderRadius: 999, overflow: 'hidden' }}>
                    <div style={{ width: `${Math.round((p.count / maxPage) * 100)}%`, height: '100%', background: 'var(--adm-accent)' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card">
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Geographic Summary</h3>
          {data.geographicSummary?.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--adm-muted)', fontSize: 13 }}>No geographic data yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {data.geographicSummary.map((g) => (
                <div key={g.location} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '8px 10px', borderRadius: 8, background: 'var(--adm-surface-alt)' }}>
                  <span>{g.location}</span>
                  <strong>{g.count}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
