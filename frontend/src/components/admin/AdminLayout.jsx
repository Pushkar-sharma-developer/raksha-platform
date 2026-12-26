import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  FileText,
  Handshake,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'complaints', label: 'Complaint Management', icon: FileText },
  { id: 'live-support', label: 'Live Support', icon: MessageSquare },
  { id: 'team', label: 'Team & Agents', icon: Users },
  { id: 'partners', label: 'Partners & Associates', icon: Handshake },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'locations', label: 'Location Records', icon: MapPin },
  { id: 'audit-logs', label: 'Audit Logs', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export default function AdminLayout({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  username,
  badges = {},
  onRefresh,
  onLogout,
  children
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="admin-shell" data-admin-theme={theme}>
      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Admin dashboard navigation">
        <div>
          <div className="admin-sidebar-brand" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, color: '#fff' }}>
                <ShieldCheck size={18} color="#8FD4C8" />
                <span>R.A.K.S.H.A Admin</span>
              </div>
              <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 2 }}>Operations &amp; Safeguarding</div>
            </div>
            <button
              type="button"
              className="admin-mobile-toggle btn btn-ghost"
              style={{ padding: 6 }}
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              <X size={16} />
            </button>
          </div>

          <nav className="admin-sidebar-nav">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const badgeVal = badges[item.id];
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  className={`admin-nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onSelectTab(item.id);
                    setSidebarOpen(false);
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </span>
                  {badgeVal > 0 && <span className="admin-nav-badge">{badgeVal}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 14, fontSize: 12, color: '#94A3B8' }}>
          <div style={{ marginBottom: 10 }}>
            Signed in as <strong style={{ color: '#fff' }}>{username}</strong>
          </div>
          <button
            type="button"
            className="btn"
            style={{
              width: '100%',
              background: 'rgba(176, 65, 62, 0.22)',
              color: '#FCA5A5',
              padding: '8px 12px',
              fontSize: 12.5
            }}
            onClick={onLogout}
          >
            <LogOut size={14} /> Log out securely
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="btn btn-outline admin-mobile-toggle"
              style={{ padding: '7px 10px' }}
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
            >
              <Menu size={16} />
            </button>
            <div>
              <h1 style={{ margin: 0, fontSize: 20, color: 'var(--adm-heading)' }}>{activeItem.label}</h1>
              <div style={{ fontSize: 12, color: 'var(--adm-muted)' }}>
                R.A.K.S.H.A Operations &amp; Case Support
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '7px 11px', fontSize: 12.5 }}
              onClick={onToggleTheme}
              aria-label="Toggle dark or light theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '7px 11px', fontSize: 12.5 }}
              onClick={onRefresh}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </header>

        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
