import React, { useEffect, useState } from 'react';
import { apiRequest, safeLocal } from '../lib/api';
import '../styles/admin.css';
import AdminLayout from '../components/admin/AdminLayout';
import OverviewSection from '../components/admin/OverviewSection';
import ComplaintsSection from '../components/admin/ComplaintsSection';
import LiveSupportSection from '../components/admin/LiveSupportSection';
import TeamAgentsSection from '../components/admin/TeamAgentsSection';
import PartnersSection from '../components/admin/PartnersSection';
import AnalyticsSection from '../components/admin/AnalyticsSection';
import LocationRecordsSection from '../components/admin/LocationRecordsSection';
import AuditLogsSection from '../components/admin/AuditLogsSection';
import SettingsSection from '../components/admin/SettingsSection';

export default function AdminPortalPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState('overview');
  const [theme, setTheme] = useState(() => (safeLocal.get('raksha_admin_theme') === 'dark' ? 'dark' : 'light'));

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');
  const [agents, setAgents] = useState([]);
  const [associates, setAssociates] = useState([]);
  const [waitingChatCount, setWaitingChatCount] = useState(0);
  const [auditRefreshSignal, setAuditRefreshSignal] = useState(0);

  useEffect(() => {
    apiRequest('/api/session')
      .then((res) => {
        if (res.admin?.authenticated) setAdminUser(res.admin.username || 'admin');
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  async function loadCoreData() {
    setStatsLoading(true);
    setStatsError('');
    try {
      const [st, ag, as] = await Promise.all([
        apiRequest('/api/admin/stats'),
        apiRequest('/api/agents'),
        apiRequest('/api/associates')
      ]);
      setStats(st);
      setWaitingChatCount(st?.waitingChats || 0);
      setAgents(Array.isArray(ag) ? ag : []);
      setAssociates(Array.isArray(as) ? as : []);
      setAuditRefreshSignal((n) => n + 1);
    } catch (err) {
      if (err.status === 401) {
        setAdminUser('');
      } else {
        setStatsError(err.message);
      }
    } finally {
      setStatsLoading(false);
    }
  }

  useEffect(() => {
    if (adminUser) {
      loadCoreData();
    }
  }, [adminUser]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await apiRequest('/api/admin/login', {
        method: 'POST',
        body: { username: username.trim(), password }
      });
      setPassword('');
      setAdminUser(res.username || username.trim());
    } catch (err) {
      setLoginError(err.message);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAdminUser('');
    setStats(null);
    setAgents([]);
    setAssociates([]);
  }

  function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    safeLocal.set('raksha_admin_theme', next);
  }

  if (!authChecked) {
    return (
      <div className="page-container">
        <div className="card" style={{ maxWidth: 420, margin: '48px auto', textAlign: 'center', color: 'var(--text-muted)' }}>
          Verifying administrator session...
        </div>
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div className="page-container">
        <section className="section">
          <div className="card" style={{ maxWidth: 420, margin: '30px auto', textAlign: 'center', padding: 32 }}>
            <span className="eyebrow-dark">Operations Console</span>
            <h1 style={{ fontSize: 23, margin: '0 0 6px', color: 'var(--navy)' }}>Administrator Sign In</h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 18px' }}>
              Sign in with your administrator credentials to manage cases and agents.
            </p>
            {loginError && (
              <div className="alert-banner" style={{ marginBottom: 14, padding: '8px 10px', textAlign: 'left', fontSize: 12.5 }}>
                {loginError}
              </div>
            )}
            <form onSubmit={handleLogin}>
              <div className="field" style={{ textAlign: 'left' }}>
                <label>Username</label>
                <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
              </div>
              <div className="field" style={{ textAlign: 'left' }}>
                <label>Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Sign In to Admin Dashboard
              </button>
            </form>
          </div>
        </section>
      </div>
    );
  }

  return (
    <AdminLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      username={adminUser}
      badges={{
        complaints: stats?.humanReviewPending || 0,
        'live-support': waitingChatCount
      }}
      onRefresh={loadCoreData}
      onLogout={handleLogout}
    >
      {activeTab === 'overview' && (
        <OverviewSection stats={stats} loading={statsLoading} error={statsError} onNavigate={setActiveTab} />
      )}

      {activeTab === 'complaints' && (
        <ComplaintsSection agents={agents} onStatsDirty={loadCoreData} />
      )}

      {activeTab === 'live-support' && (
        <LiveSupportSection onQueueChange={setWaitingChatCount} />
      )}

      {activeTab === 'team' && (
        <TeamAgentsSection agents={agents} onReload={loadCoreData} />
      )}

      {activeTab === 'partners' && (
        <PartnersSection associates={associates} onReload={loadCoreData} />
      )}

      {activeTab === 'analytics' && <AnalyticsSection />}

      {activeTab === 'locations' && <LocationRecordsSection onAuditUpdated={loadCoreData} />}

      {activeTab === 'audit-logs' && <AuditLogsSection refreshSignal={auditRefreshSignal} />}

      {activeTab === 'settings' && (
        <SettingsSection theme={theme} onToggleTheme={handleToggleTheme} onSaved={loadCoreData} />
      )}
    </AdminLayout>
  );
}
