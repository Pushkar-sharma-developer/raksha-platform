import React, { useState } from 'react';
import { apiRequest } from '../../lib/api';

const EMPTY_FORM = {
  id: '',
  name: '',
  role: 'Support Agent',
  gender: 'unspecified',
  specialty: '',
  languagesText: 'English, Hindi',
  bio: '',
  username: '',
  password: '',
  isLeadership: false,
  photoUrl: ''
};

export default function TeamAgentsSection({ agents, onReload }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handlePhotoFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Please upload a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > 180 * 1024) {
      setError('Image size must be under 180 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((prev) => ({ ...prev, photoUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        role: form.role.trim(),
        gender: form.gender,
        specialty: form.specialty.trim(),
        languages: form.languagesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        bio: form.bio.trim(),
        isLeadership: form.isLeadership,
        photoUrl: form.photoUrl
      };
      if (form.username.trim()) payload.username = form.username.trim();
      if (form.password) payload.password = form.password;

      if (form.id) {
        await apiRequest(`/api/agents/${form.id}`, { method: 'PATCH', body: payload });
      } else {
        await apiRequest('/api/agents', { method: 'POST', body: payload });
      }

      setForm(EMPTY_FORM);
      onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(agent) {
    setError('');
    try {
      await apiRequest(`/api/agents/${agent._id}`, {
        method: 'PATCH',
        body: { active: agent.active === false }
      });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(agent) {
    if (!window.confirm(`Remove ${agent.name}? Cases assigned to them will become unassigned.`)) return;
    setError('');
    try {
      await apiRequest(`/api/agents/${agent._id}`, { method: 'DELETE' });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <form className="admin-card" onSubmit={handleSubmit}>
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>
          {form.id ? 'Edit Team / Agent Profile' : 'Add Team Member or Trained Agent'}
        </h3>
        {error && <div className="alert-banner" style={{ marginBottom: 12, padding: '8px 10px' }}>{error}</div>}

        <div className="field">
          <label>Avatar Photo (PNG/JPEG/WebP, max 180 KB)</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoFile} />
        </div>

        <div className="form-grid" style={{ gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Full Name</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Role / Designation</label>
            <input type="text" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          </div>
        </div>

        <div className="form-grid" style={{ gap: 12, marginTop: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Gender (for female-agent requests)</label>
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="unspecified">Unspecified</option>
              <option value="female">Female Agent</option>
              <option value="male">Male Agent</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Languages (comma separated)</label>
            <input type="text" value={form.languagesText} onChange={(e) => setForm({ ...form, languagesText: e.target.value })} />
          </div>
        </div>
        <div className="field" style={{ marginTop: 12, marginBottom: 0 }}>
          <label>Specialty</label>
          <input type="text" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} placeholder="e.g. Sextortion & Takedown" />
        </div>

        <div className="field" style={{ marginTop: 12 }}>
          <label>Public Bio</label>
          <textarea rows={2} style={{ minHeight: 70 }} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </div>

        <div className="form-grid" style={{ gap: 12 }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Agent Username</label>
            <input type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="e.g. priya.adv" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>{form.id ? 'New Password (leave blank to keep)' : 'Password (min 8 chars)'}</label>
            <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '14px 0', fontSize: 13 }}>
          <input
            type="checkbox"
            checked={form.isLeadership}
            onChange={(e) => setForm({ ...form, isLeadership: e.target.checked })}
          />
          <span>Leadership-only profile (shown on Home page without portal login)</span>
        </label>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Profile'}
          </button>
          {form.id && (
            <button type="button" className="btn btn-outline" onClick={() => setForm(EMPTY_FORM)}>
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div className="admin-card">
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Team &amp; Trained Agents ({agents.length})</h3>
        {agents.length === 0 ? (
          <p style={{ color: 'var(--adm-muted)', fontSize: 13, margin: 0 }}>No team profiles yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {agents.map((a) => (
              <div
                key={a._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--adm-surface-alt)',
                  border: '1px solid var(--adm-border)'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{a.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--adm-muted)' }}>
                    {a.role} {a.gender === 'female' ? '· Female Agent' : a.gender === 'male' ? '· Male Agent' : ''} · {a.isLeadership ? 'Leadership' : a.username ? `@${a.username}` : 'No login'} ·{' '}
                    <strong style={{ color: a.active === false ? '#B0413E' : '#0E7C7B' }}>
                      {a.active === false ? 'Inactive' : 'Active'}
                    </strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() =>
                      setForm({
                        id: a._id,
                        name: a.name || '',
                        role: a.role || '',
                        gender: a.gender || 'unspecified',
                        specialty: a.specialty || '',
                        languagesText: (a.languages || ['English', 'Hindi']).join(', '),
                        bio: a.bio || '',
                        username: a.username || '',
                        password: '',
                        isLeadership: Boolean(a.isLeadership),
                        photoUrl: a.photoUrl || ''
                      })
                    }
                  >
                    Edit
                  </button>
                  <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleToggleActive(a)}>
                    {a.active === false ? 'Activate' : 'Deactivate'}
                  </button>
                  <button type="button" className="btn btn-danger-soft" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => handleDelete(a)}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
