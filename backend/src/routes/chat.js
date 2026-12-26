import crypto from 'node:crypto';
import express from 'express';
import { redactError } from '../config/env.js';
import { store } from '../db/store.js';
import { issueRoleSession, requireAuth, verifyRoleCredential } from '../middleware/auth.js';
import { cleanString, safeHttpUrl } from '../middleware/sanitize.js';
import { generateAssistantReply } from '../services/ai.js';
import { buildTakedownDraft } from '../services/automation.js';

const router = express.Router();

// Issues or verifies a signed HttpOnly visitor chat session cookie (prevents chat hijacking)
router.post('/chat/session', async (req, res) => {
  try {
    const verified = await verifyRoleCredential(req.headers.cookie || '', 'chat').catch(() => null);
    if (verified?.entity?.sessionId) {
      return res.json({ sessionId: verified.entity.sessionId });
    }
    const sessionId = `chat_${crypto.randomBytes(10).toString('hex')}`;
    const { csrfToken } = issueRoleSession(res, { role: 'chat', sub: sessionId, sessionId });
    return res.json({ sessionId, csrfToken });
  } catch (err) {
    console.error('[Chat Session Error]', redactError(err));
    return res.status(500).json({ error: 'Could not initialize chat session.' });
  }
});

router.get('/chat/sessions/waiting', requireAuth(['admin', 'agent']), async (_req, res) => {
  try {
    const waiting = await store.listWaitingChats();
    return res.json(waiting);
  } catch (err) {
    console.error('[Waiting Chats Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load waiting chats.' });
  }
});

router.get('/chat/:sessionId/messages', requireAuth(['admin', 'agent']), async (req, res) => {
  try {
    const sessionId = cleanString(req.params.sessionId, 120);
    const session = await store.findChatSession(sessionId);
    if (!session) return res.json([]);

    if (
      req.authRole === 'agent' &&
      session.status === 'active' &&
      session.assignedAgentId &&
      String(session.assignedAgentId) !== String(req.agent._id)
    ) {
      return res.status(403).json({ error: 'This live chat session is assigned to another agent.' });
    }

    return res.json(session.messages || []);
  } catch (err) {
    console.error('[Chat History Error]', redactError(err));
    return res.status(500).json({ error: 'Could not fetch chat messages.' });
  }
});

// Survivor fetches their own verified chat history via signed HttpOnly raksha_chat_sid cookie
router.get('/chat/my-history', async (req, res) => {
  try {
    const verified = await verifyRoleCredential(req.headers.cookie || '', 'chat').catch(() => null);
    if (!verified?.entity?.sessionId) return res.json({ session: null, messages: [] });
    const session = await store.findChatSession(verified.entity.sessionId);
    if (!session) return res.json({ session: null, messages: [] });
    return res.json({
      session: {
        sessionId: session.sessionId,
        status: session.status,
        assignedAgentName: session.assignedAgentName || null
      },
      messages: session.messages || []
    });
  } catch (err) {
    console.error('[Visitor Chat History Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load chat history.' });
  }
});

router.post('/ai/assist', async (req, res) => {
  try {
    const message = cleanString(req.body?.message, 1500);
    const language = ['en', 'hi', 'hinglish'].includes(req.body?.language) ? req.body.language : 'en';
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const result = await generateAssistantReply({ message, language, history });
    return res.json(result);
  } catch (err) {
    console.error('[AI Assist Error]', redactError(err));
    return res.status(500).json({ error: 'Assistant temporarily unavailable.' });
  }
});

router.post('/ai/takedown-draft', (req, res) => {
  const platformName = cleanString(req.body?.platform, 80) || 'Online Platform';
  const incidentType = cleanString(req.body?.incidentType, 120) || 'Non-consensual intimate / morphed image';
  const profileUrl = safeHttpUrl(req.body?.profileUrl);
  const targetUrl = safeHttpUrl(req.body?.targetUrl);
  const suspectHandle = cleanString(req.body?.suspectHandle, 120);
  const description = cleanString(req.body?.description, 2000);

  const draft = buildTakedownDraft({
    platformName,
    incidentType,
    profileUrl,
    targetUrl,
    description,
    suspectHandle
  });

  return res.json(draft);
});

export default router;
