import express from 'express';
import bcrypt from 'bcryptjs';
import { redactError } from '../config/env.js';
import { store } from '../db/store.js';
import { clearRoleSession, issueRoleSession, loginLimiter, requireAuth } from '../middleware/auth.js';
import { cleanString } from '../middleware/sanitize.js';
import { isValidId, validateAgentInput } from '../middleware/validators.js';

const router = express.Router();

router.get('/public', async (_req, res) => {
  try {
    const list = await store.listAgents();
    return res.json(
      list
        .filter((a) => a.active !== false)
        .map((a) => ({
          _id: a._id,
          name: a.name,
          role: a.role,
          gender: a.gender || 'unspecified',
          bio: a.bio || '',
          languages: a.languages || ['English', 'Hindi'],
          specialty: a.specialty || '',
          isLeadership: Boolean(a.isLeadership),
          photoUrl: a.photoUrl || ''
        }))
    );
  } catch (err) {
    console.error('[Public Agents Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load team.' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const username = cleanString(req.body?.username, 80).toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const agent = await store.findAgentByUsername(username);
    if (!agent || !agent.passwordHash || agent.active === false) {
      await store.createAuditLog({
        actorRole: 'agent',
        actorId: username,
        actorName: username,
        action: 'AGENT_LOGIN_FAILED',
        summary: `Failed agent login attempt for @${username}.`
      });
      return res.status(401).json({ error: 'Invalid credentials or inactive account.' });
    }

    const ok = await bcrypt.compare(password, agent.passwordHash);
    if (!ok) {
      await store.createAuditLog({
        actorRole: 'agent',
        actorId: agent._id,
        actorName: agent.name,
        action: 'AGENT_LOGIN_FAILED',
        summary: `Failed password check for agent @${username}.`
      });
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const { csrfToken } = issueRoleSession(res, {
      role: 'agent',
      sub: agent._id,
      name: agent.name,
      username: agent.username
    });

    await store.createAuditLog({
      actorRole: 'agent',
      actorId: agent._id,
      actorName: agent.name,
      action: 'AGENT_LOGIN_SUCCESS',
      summary: `Agent ${agent.name} logged in.`
    });

    return res.json({
      authenticated: true,
      csrfToken,
      name: agent.name,
      role: agent.role,
      agentId: agent._id
    });
  } catch (err) {
    console.error('[Agent Login Error]', redactError(err));
    return res.status(500).json({ error: 'Agent login failed.' });
  }
});

router.get('/session', requireAuth('agent'), (req, res) => {
  return res.json({
    authenticated: true,
    name: req.agent.name,
    role: req.agent.role,
    agentId: req.agent._id
  });
});

router.post('/logout', async (req, res) => {
  try {
    await clearRoleSession(req, res, 'agent');
    return res.json({ ok: true });
  } catch (err) {
    console.error('[Agent Logout Error]', redactError(err));
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

router.get('/', requireAuth('admin'), async (_req, res) => {
  try {
    const list = await store.listAgents();
    return res.json(
      list.map((a) => ({
        _id: a._id,
        name: a.name,
        role: a.role,
        gender: a.gender || 'unspecified',
        bio: a.bio || '',
        languages: a.languages || ['English', 'Hindi'],
        specialty: a.specialty || '',
        isLeadership: Boolean(a.isLeadership),
        photoUrl: a.photoUrl || '',
        username: a.username || null,
        active: a.active !== false
      }))
    );
  } catch (err) {
    console.error('[Admin List Agents Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load agents.' });
  }
});

router.post('/', requireAuth('admin'), async (req, res) => {
  try {
    const validated = validateAgentInput(req.body, false);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const data = validated.value;

    if (!data.isLeadership && (!data.username || !data.password)) {
      return res.status(400).json({ error: 'Non-leadership agents require a username and password (min 8 chars).' });
    }
    if (data.username) {
      const exists = await store.findAgentByUsername(data.username);
      if (exists) return res.status(409).json({ error: 'That username is already taken.' });
    }

    const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : null;
    const { password: _removed, ...rest } = data;

    const created = await store.createAgent({
      ...rest,
      passwordHash,
      active: true
    });

    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'AGENT_CREATED',
      targetType: 'agent',
      targetId: created._id,
      summary: `Created ${created.isLeadership ? 'leadership' : 'agent'} profile for ${created.name}.`
    });

    return res.status(201).json({
      _id: created._id,
      name: created.name,
      role: created.role,
      isLeadership: created.isLeadership,
      username: created.username
    });
  } catch (err) {
    console.error('[Create Agent Error]', redactError(err));
    return res.status(500).json({ error: 'Could not create agent.' });
  }
});

router.patch('/:id', requireAuth('admin'), async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid agent ID.' });
    const existing = await store.findAgentById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Agent not found.' });

    const validated = validateAgentInput(req.body, true);
    if (validated.error) return res.status(400).json({ error: validated.error });
    const patch = { ...validated.value };

    if (patch.username && patch.username !== existing.username) {
      const conflict = await store.findAgentByUsername(patch.username);
      if (conflict && conflict._id !== existing._id) {
        return res.status(409).json({ error: 'That username is already taken.' });
      }
    }

    if (patch.password) {
      patch.passwordHash = await bcrypt.hash(patch.password, 10);
      patch.sessionInvalidBefore = Date.now();
      delete patch.password;
    }
    if (patch.active === false) {
      patch.sessionInvalidBefore = Date.now();
    }

    const updated = await store.updateAgent(req.params.id, patch);

    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: patch.active === false ? 'AGENT_DEACTIVATED' : 'AGENT_UPDATED',
      targetType: 'agent',
      targetId: updated._id,
      summary: `Updated agent profile ${updated.name} (active: ${updated.active !== false}).`
    });

    return res.json({ ok: true, _id: updated._id });
  } catch (err) {
    console.error('[Update Agent Error]', redactError(err));
    return res.status(500).json({ error: 'Could not update agent.' });
  }
});

router.delete('/:id', requireAuth('admin'), async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid agent ID.' });
    const existing = await store.findAgentById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Agent not found.' });

    await store.deleteAgent(req.params.id);

    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'AGENT_DELETED',
      targetType: 'agent',
      targetId: req.params.id,
      summary: `Deleted agent profile ${existing.name}.`
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('[Delete Agent Error]', redactError(err));
    return res.status(500).json({ error: 'Could not delete agent.' });
  }
});

export default router;
