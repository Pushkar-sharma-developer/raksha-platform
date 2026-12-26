import React, { useState } from 'react';
import { apiRequest } from '../../lib/api';

const EMPTY = { id: '', name: '', tier: 'Partner', websiteUrl: '', logoUrl: '', description: '' };

export default function PartnersSection({ associates, onReload }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        tier: form.tier,
        websiteUrl: form.websiteUrl.trim(),
        logoUrl: form.logoUrl.trim(),
        description: form.description.trim()
      };
      if (form.id) {
        await apiRequest(`/api/associates/${form.id}`, { method: 'PATCH', body: payload });
      } else {
        await apiRequest('/api/associates', { method: 'POST', body: payload });
      }
      setForm(EMPTY);
      onReload();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Remove partner "${item.name}"?`)) return;
    setError('');
    try {
      await apiRequest(`/api/associates/${item._id}`, { method: 'DELETE' });
      onReload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <form className="admin-card" onSubmit={handleSubmit}>
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>
          {form.id ? 'Edit Partner / Associate' : 'Add Partner / Associate'}
        </h3>
        {error && <div className="alert-banner" style={{ marginBottom: 12, padding: '8px 10px' }}>{error}</div>}

        <div className="field">
          <label>Organization Name</label>
          <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div className="field">
          <label>Partner Tier</label>
          <select value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
            <option>Partner</option>
            <option>Bronze</option>
            <option>Silver</option>
            <option>Gold</option>
          </select>
        </div>
        <div className="field">
          <label>Website URL (https://...)</label>
          <input type="url" value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} />
        </div>
        <div className="field">
          <label>Logo URL (optional)</label>
          <input type="url" value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} />
        </div>
        <div className="field">
          <label>Description</label>
          <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Add Partner'}
          </button>
          {form.id && (
            <button type="button" className="btn btn-outline" onClick={() => setForm(EMPTY)}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="admin-card">
        <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Partners &amp; Campus Associates ({associates.length})</h3>
        {associates.length === 0 ? (
          <p style={{ color: 'var(--adm-muted)', fontSize: 13, margin: 0 }}>No partners listed yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {associates.map((a) => (
              <div
                key={a._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--adm-surface-alt)',
                  border: '1px solid var(--adm-border)'
                }}
              >
                <div>
                  <strong style={{ fontSize: 14 }}>{a.name}</strong>
                  <div style={{ fontSize: 12, color: 'var(--adm-muted)' }}>
                    {a.tier} {a.websiteUrl ? `· ${a.websiteUrl}` : ''}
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
                        tier: a.tier || 'Partner',
                        websiteUrl: a.websiteUrl || '',
                        logoUrl: a.logoUrl || '',
                        description: a.description || ''
                      })
                    }
                  >
                    Edit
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
