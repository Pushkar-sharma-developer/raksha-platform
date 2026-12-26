import React from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';

export default function OverviewSection({ stats, loading, error, onNavigate }) {
  if (loading) {
    return (
      <div className="admin-kpi-grid">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="admin-skeleton" />
        ))}
      </div>
    );
  }

  if (error) {
    return <div className="alert-banner">{error}</div>;
  }

  if (!stats) return null;

  const kpis = [
    { label: 'Total Complaints', val: stats.totalCases || 0 },
    { label: 'Pending Review', val: stats.byStatus?.['Pending Review'] || 0 },
    { label: 'Under Investigation', val: stats.byStatus?.['Under Investigation'] || 0 },
    { label: 'Resolved Cases', val: stats.byStatus?.Resolved || 0 },
    { label: 'Critical Priority', val: stats.criticalCount || 0 },
    { label: 'Under-18 Cases', val: stats.minorCases || 0 },
    { label: 'Active Agents', count: stats.activeAgents || 0, val: stats.activeAgents || 0 },
    { label: 'Waiting Live Chats', val: stats.waitingChats || 0 }
  ];

  const trend = stats.dailyIntakeTrend || [];
  const maxTrend = Math.max(1, ...trend.map((d) => d.count));

  const statusEntries = [
    { label: 'Pending Review', count: stats.byStatus?.['Pending Review'] || 0, color: '#C89B3C' },
    { label: 'Under Investigation', count: stats.byStatus?.['Under Investigation'] || 0, color: '#2563EB' },
    { label: 'Filed with Portal', count: stats.byStatus?.['Filed with Portal'] || 0, color: '#0E7C7B' },
    { label: 'Resolved', count: stats.byStatus?.Resolved || 0, color: '#4338CA' }
  ];
  const totalForBars = Math.max(1, stats.totalCases || 0);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {stats.humanReviewPending > 0 && (
        <div className="alert-banner" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} />
            <span>
              <strong>{stats.humanReviewPending}</strong> urgent or under-18 case(s) require human agent review.
            </span>
          </span>
          <button type="button" className="btn btn-danger" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => onNavigate('complaints')}>
            Review Queue →
          </button>
        </div>
      )}

      <div className="admin-kpi-grid">
        {kpis.map((k) => (
          <div className="admin-kpi" key={k.label}>
            <div className="admin-kpi-label">{k.label}</div>
            <div className="admin-kpi-val">{k.val}</div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="admin-card">
          <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>14-Day Complaint Intake</h3>
          <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--adm-muted)' }}>
            Genuine daily submission counts from database records.
          </p>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 140, paddingTop: 10 }}>
            {trend.map((d) => {
              const pct = Math.round((d.count / maxTrend) * 100);
              return (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.count} complaint(s)`}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    height: '100%',
                    justifyContent: 'flex-end'
                  }}
                >
                  <span style={{ fontSize: 10, color: 'var(--adm-muted)' }}>{d.count > 0 ? d.count : ''}</span>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 26,
                      height: `${Math.max(4, pct)}%`,
                      background: d.count > 0 ? 'var(--adm-accent)' : 'var(--adm-border)',
                      borderRadius: '4px 4px 0 0',
                      transition: 'height 0.25s ease'
                    }}
                  />
                  <span style={{ fontSize: 9.5, color: 'var(--adm-muted)' }}>{d.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="admin-card">
          <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>Status Distribution</h3>
          <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--adm-muted)' }}>
            Active pipeline across {stats.totalCases || 0} total cases.
          </p>
          <div style={{ display: 'grid', gap: 12 }}>
            {statusEntries.map((s) => {
              const pct = Math.round((s.count / totalForBars) * 100);
              return (
                <div key={s.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                    <span>{s.label}</span>
                    <strong className="mono">{s.count} ({pct}%)</strong>
                  </div>
                  <div style={{ height: 8, background: 'var(--adm-surface-alt)', borderRadius: 999, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: s.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="admin-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Recent Administrative Activity</h3>
          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => onNavigate('audit-logs')}>
            Full Audit Log →
          </button>
        </div>
        {!stats.recentActivity?.length ? (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--adm-muted)' }}>No recorded admin events yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {stats.recentActivity.map((log, i) => (
              <div
                key={log._id || i}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '9px 12px',
                  borderRadius: 8,
                  background: 'var(--adm-surface-alt)',
                  fontSize: 12.5
                }}
              >
                <div>
                  <span className="mono" style={{ fontWeight: 700, color: 'var(--adm-accent)', marginRight: 8 }}>
                    {log.action}
                  </span>
                  <span>{log.summary}</span>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                  {log.actorName} · {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="disclaimer-banner" style={{ margin: 0 }}>
        <AlertTriangle size={17} style={{ flex: 'none', marginTop: 2 }} />
        <div>
          <strong>Safeguarding Reminder:</strong> Anonymous reporter identities and account emails are automatically masked by the server. Never export or share case details outside authorized legal/support channels.
        </div>
      </div>
    </div>
  );
}
