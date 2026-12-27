import crypto from 'node:crypto';
import { redactError } from '../config/env.js';
import { store } from '../db/store.js';
import { verifyRoleCredential } from '../middleware/auth.js';
import { cleanString, formatIstDateTime } from '../middleware/sanitize.js';
import { sendAdminNotificationEmail } from '../services/email.js';
import { canNotifyAdminForActor } from '../services/freeTierGuard.js';

const RATE_WINDOW_MS = 10_000;
const RATE_MAX_MSGS = 15;

function allowSocketMessage(socket) {
  const now = Date.now();
  const timestamps = (socket.msgTimestamps || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_MSGS) {
    socket.msgTimestamps = timestamps;
    return false;
  }
  timestamps.push(now);
  socket.msgTimestamps = timestamps;
  return true;
}

export function setupChatSocket(io) {
  io.use(async (socket, next) => {
    const cookieHeader = socket.handshake?.headers?.cookie || '';
    const requestedChannel = socket.handshake?.auth?.channel || 'visitor';

    if (requestedChannel === 'admin') {
      try {
        const verified = await verifyRoleCredential(cookieHeader, 'admin');
        if (!verified) return next(new Error('Admin session cookie invalid or expired'));
        socket.clientRole = 'admin';
        socket.staffKey = `admin:${verified.entity.username}`;
        socket.staffName = verified.entity.username || 'R.A.K.S.H.A Admin';
        socket.tokenExp = (verified.decoded.exp || 0) * 1000;
        return next();
      } catch {
        return next(new Error('Unauthorized admin socket'));
      }
    }

    if (requestedChannel === 'agent') {
      try {
        const verified = await verifyRoleCredential(cookieHeader, 'agent');
        if (!verified) return next(new Error('Agent session cookie invalid or inactive'));
        socket.clientRole = 'agent';
        socket.staffKey = `agent:${verified.entity._id}`;
        socket.agentId = verified.entity._id;
        socket.staffName = verified.entity.name;
        socket.tokenExp = (verified.decoded.exp || 0) * 1000;
        return next();
      } catch {
        return next(new Error('Unauthorized agent socket'));
      }
    }

    // Visitor channel: requires verified signed HttpOnly chat cookie (anti-hijack)
    try {
      const verified = await verifyRoleCredential(cookieHeader, 'chat');
      if (!verified?.entity?.sessionId) {
        return next(new Error('Visitor chat session cookie missing — call POST /api/chat/session first'));
      }
      socket.clientRole = 'user';
      socket.visitorSessionId = verified.entity.sessionId;
      socket.tokenExp = (verified.decoded.exp || 0) * 1000;
      return next();
    } catch {
      return next(new Error('Unauthorized visitor chat session'));
    }
  });

  io.on('connection', async (socket) => {
    function isTokenStillValid() {
      if (socket.tokenExp && Date.now() > socket.tokenExp) {
        socket.disconnect(true);
        return false;
      }
      return true;
    }

    if (socket.clientRole === 'admin' || socket.clientRole === 'agent') {
      socket.join('staff');
      const waiting = await store.listWaitingChats();
      socket.emit('chat:pending-list', waiting);
    } else if (socket.clientRole === 'user') {
      socket.join(`session:${socket.visitorSessionId}`);
    }

    socket.on('chat:start', async ({ language } = {}, ack) => {
      if (!isTokenStillValid()) return ack?.({ ok: false, error: 'Session expired' });
      if (socket.clientRole !== 'user') {
        return ack?.({ ok: false, error: 'Only survivors can start a support chat.' });
      }
      const sid = socket.visitorSessionId;
      socket.join(`session:${sid}`);
      const prevSession = await store.findChatSession(sid);
      const shouldNotifyAdmin = !prevSession || prevSession.status === 'closed' || !prevSession.adminNotifiedAt;
      const session = await store.createOrReopenChat(sid, cleanString(language || 'en', 12));
      io.to('staff').emit('chat:new-request', {
        sessionId: sid,
        language: session.language,
        createdAt: session.createdAt
      });

      if (shouldNotifyAdmin) {
        const actorHash = crypto
          .createHash('sha256')
          .update(`${socket.handshake?.address || ''}|${sid}`)
          .digest('hex')
          .slice(0, 16);
        if (canNotifyAdminForActor('chat', actorHash)) {
          await store.markChatAdminNotified(sid).catch(() => {});
          sendAdminNotificationEmail({
            kind: 'admin_chat',
            typeLabel: 'Human Chat Request',
            refOrChatId: sid,
            timestampIst: formatIstDateTime(session.createdAt || new Date().toISOString()),
            dedupeKey: `admin_chat:${sid}:${prevSession?.status === 'closed' ? Date.now() : 'initial'}`
          }).catch(() => {});
        }
      }

      return ack?.({ ok: true, sessionId: sid, status: session.status });
    });

    socket.on('chat:accept', async ({ sessionId } = {}, ack) => {
      if (!isTokenStillValid()) return ack?.({ ok: false, error: 'Session expired' });
      if (socket.clientRole !== 'admin' && socket.clientRole !== 'agent') {
        return ack?.({ ok: false, error: 'Insufficient permissions.' });
      }
      const sid = cleanString(sessionId, 120);
      if (!sid) return ack?.({ ok: false, error: 'sessionId is required.' });

      const accepted = await store.acceptChat(sid, {
        role: socket.clientRole,
        staffKey: socket.staffKey,
        agentId: socket.agentId || null,
        agentName: socket.staffName
      });

      if (!accepted) {
        return ack?.({ ok: false, error: 'Chat session already accepted or closed.' });
      }

      socket.join(`session:${sid}`);
      io.to('staff').emit('chat:taken', { sessionId: sid, agentName: socket.staffName });
      io.to(`session:${sid}`).emit('chat:accepted', {
        sessionId: sid,
        agentName: socket.staffName
      });
      return ack?.({ ok: true, sessionId: sid });
    });

    socket.on('chat:message', async ({ sessionId, text } = {}, ack) => {
      if (!isTokenStillValid()) return ack?.({ ok: false, error: 'Session expired' });
      if (!allowSocketMessage(socket)) {
        return ack?.({ ok: false, error: 'Message rate limit reached. Please slow down.' });
      }

      const cleanText = cleanString(text, 1500);
      if (!cleanText) return ack?.({ ok: false, error: 'Message cannot be empty.' });

      let sid = '';
      if (socket.clientRole === 'user') {
        sid = socket.visitorSessionId; // Strictly derive visitor session server-side
      } else {
        sid = cleanString(sessionId, 120);
        if (!sid) return ack?.({ ok: false, error: 'sessionId is required.' });
        const existing = await store.findChatSession(sid);
        if (!existing || existing.status === 'closed') {
          return ack?.({ ok: false, error: 'Chat session is not active.' });
        }
        if (
          socket.clientRole === 'agent' &&
          existing.assignedStaffKey &&
          existing.assignedStaffKey !== socket.staffKey
        ) {
          return ack?.({ ok: false, error: 'Unauthorized: chat belongs to another agent.' });
        }
        socket.join(`session:${sid}`);
      }

      const message = await store.appendChatMessage(sid, {
        messageId: crypto.randomUUID(),
        sender: socket.clientRole,
        senderName: socket.clientRole === 'user' ? 'Survivor' : socket.staffName,
        text: cleanText
      });

      io.to(`session:${sid}`).emit('chat:message', {
        sessionId: sid,
        ...message
      });

      return ack?.({ ok: true, message });
    });

    socket.on('chat:close', async ({ sessionId } = {}, ack) => {
      if (!isTokenStillValid()) return ack?.({ ok: false, error: 'Session expired' });

      const sid = socket.clientRole === 'user' ? socket.visitorSessionId : cleanString(sessionId, 120);
      if (!sid) return ack?.({ ok: false, error: 'sessionId is required.' });

      const existing = await store.findChatSession(sid);
      if (!existing) return ack?.({ ok: false, error: 'Session not found.' });

      if (
        socket.clientRole === 'agent' &&
        existing.assignedStaffKey &&
        existing.assignedStaffKey !== socket.staffKey
      ) {
        return ack?.({ ok: false, error: 'Unauthorized to close another agent session.' });
      }

      await store.closeChat(sid);
      io.to(`session:${sid}`).emit('chat:closed', { sessionId: sid });
      io.to('staff').emit('chat:taken', { sessionId: sid });
      return ack?.({ ok: true });
    });
  });
}
