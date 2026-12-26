import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';

export default function SettingsSection({ theme, onToggleTheme, onSaved }) {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/admin/settings')
      .then(setSettings)
      .catch((err) => setError(err.message));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const updated = await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: {
          requireHumanReviewForMinor: settings.requireHumanReviewForMinor,
          requireHumanReviewForUrgent: settings.requireHumanReviewForUrgent,
          autoAssignEnabled: settings.autoAssignEnabled,
          locationRetentionDays: Number(settings.locationRetentionDays)
        }
      });
      setSettings((prev) => ({ ...prev, ...updated }));
      setMsg('Safeguarding and retention settings updated.');
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return <div className="admin-skeleton" style={{ height: 200 }} />;

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <form className="admin-card" onSubmit={handleSave}>
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Safeguarding &amp; Retention Policies</h3>
        {error && <div className="alert-banner" style={{ marginBottom: 12 }}>{error}</div>}
        {msg && <div className="safety-banner" style={{ marginBottom: 12 }}>{msg}</div>}

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, fontSize: 13.5 }}>
          <input
            type="checkbox"
            checked={Boolean(settings.requireHumanReviewForMinor)}
            onChange={(e) => setSettings({ ...settings, requireHumanReviewForMinor: e.target.checked })}
          />
          <span>Require mandatory human agent review on all Under-18 cases</span>
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, fontSize: 13.5 }}>
          <input
            type="checkbox"
            checked={Boolean(settings.requireHumanReviewForUrgent)}
            onChange={(e) => setSettings({ ...settings, requireHumanReviewForUrgent: e.target.checked })}
          />
          <span>Require human review note before resolving Critical / Ongoing Urgent cases</span>
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, fontSize: 13.5 }}>
          <input
            type="checkbox"
            checked={Boolean(settings.autoAssignEnabled)}
            onChange={(e) => setSettings({ ...settings, autoAssignEnabled: e.target.checked })}
          />
          <span>Auto-balance incoming complaints across active support agents</span>
        </label>

        <div className="field">
          <label>Consented Location Record Retention (Days, 1–90)</label>
          <input
            type="number"
            min={1}
            max={90}
            value={settings.locationRetentionDays || 30}
            onChange={(e) => setSettings({ ...settings, locationRetentionDays: e.target.value })}
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <div className="admin-card">
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Security &amp; Environment Posture</h3>
        <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
            <span style={{ color: 'var(--adm-muted)' }}>Session Transport</span>
            <strong>HttpOnly + SameSite={settings.security?.cookieSameSite}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
            <span style={{ color: 'var(--adm-muted)' }}>CSRF Protection</span>
            <strong>Enabled (HMAC Double-Submit)</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
            <span style={{ color: 'var(--adm-muted)' }}>Database Mode</span>
            <strong>{settings.security?.dbMode}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
            <span style={{ color: 'var(--adm-muted)' }}>AI Provider</span>
            <strong>{settings.security?.aiProvider}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
            <span style={{ color: 'var(--adm-muted)' }}>Transactional Email</span>
            <strong>{settings.security?.emailProvider}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
            <span style={{ color: 'var(--adm-muted)' }}>Paid Services / SMS OTP</span>
            <strong>None (100% Free Tiers Only · No Card)</strong>
          </div>
          {settings.security?.freeTierStatus?.services && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--adm-border)' }}>
              <span style={{ color: 'var(--adm-muted)' }}>Daily Free Quota (Hard Stop)</span>
              <strong>
                Email {settings.security.freeTierStatus.services.email.usedToday}/{settings.security.freeTierStatus.services.email.dailyLimit}
                {' · '}
                AI {settings.security.freeTierStatus.services.gemini.usedToday + settings.security.freeTierStatus.services.groq.usedToday}/
                {settings.security.freeTierStatus.services.gemini.dailyLimit + settings.security.freeTierStatus.services.groq.dailyLimit}
              </strong>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 }}>
            <span style={{ color: 'var(--adm-muted)' }}>Admin Dashboard Theme</span>
            <button type="button" className="btn btn-outline" style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={onToggleTheme}>
              Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
