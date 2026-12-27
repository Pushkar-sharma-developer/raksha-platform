import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import { env, redactError } from './config/env.js';
import { getFreeTierStatus } from './services/freeTierGuard.js';
import { getDbMode, initDatabase } from './db/store.js';
import { apiLimiter, ensureCsrfCookie, requireCsrf, verifyRoleCredential } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import complaintRoutes from './routes/complaints.js';
import agentRoutes from './routes/agents.js';
import associateRoutes from './routes/associates.js';
import adminRoutes from './routes/admin.js';
import chatRoutes from './routes/chat.js';
import analyticsRoutes from './routes/analytics.js';
import { setupChatSocket } from './sockets/chatSocket.js';
import { startEmailRetryWorker } from './services/email.js';

export function createRakshaServer() {
  const app = express();
  app.set('trust proxy', 1);
  const server = http.createServer(app);

  function corsOriginCheck(origin, callback) {
    if (!origin) return callback(null, true);
    if (
      env.ALLOWED_ORIGINS.includes(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
      /^https:\/\/([a-z0-9-]+--)?raksha-ind\.netlify\.app$/i.test(origin)
    ) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false
    })
  );
  app.use(cors({ origin: corsOriginCheck, credentials: true }));
  app.use(express.json({ limit: '3mb' }));
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'R.A.K.S.H.A Backend API v2',
      dbMode: getDbMode(),
      aiProvider: env.GEMINI_API_KEY ? 'gemini' : env.GROQ_API_KEY ? 'groq' : 'built-in-multilingual',
      emailProvider: env.BREVO_API_KEY ? 'brevo' : 'console-dev',
      paidServicesEnabled: false,
      smsOtpEnabled: false,
      freeTierStatus: getFreeTierStatus()
    });
  });

  app.get('/api/csrf', (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    res.json({ csrfToken });
  });

  // Safe non-throwing session state probe for UI hydration (also primes CSRF cookie)
  app.get('/api/session', async (req, res) => {
    const csrfToken = ensureCsrfCookie(req, res);
    const cookieHeader = req.headers.cookie || '';
    const [u, a, adm] = await Promise.all([
      verifyRoleCredential(cookieHeader, 'user').catch(() => null),
      verifyRoleCredential(cookieHeader, 'agent').catch(() => null),
      verifyRoleCredential(cookieHeader, 'admin').catch(() => null)
    ]);
    res.json({
      csrfToken,
      user: u ? { authenticated: true, name: u.entity.name, email: u.entity.email } : null,
      agent: a ? { authenticated: true, name: a.entity.name, role: a.entity.role, agentId: a.entity._id } : null,
      admin: adm ? { authenticated: true, username: adm.entity.username } : null
    });
  });

  // Enforce double-submit HMAC CSRF verification on all state-changing API routes
  app.use('/api', requireCsrf);

  app.use('/api/auth', authRoutes);
  app.use('/api/complaints', complaintRoutes);
  app.use('/api/agents', agentRoutes);
  app.use('/api/associates', associateRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', chatRoutes);
  app.use('/api/analytics', analyticsRoutes);

  app.use((err, _req, res, _next) => {
    console.error('[Unhandled Error]', redactError(err));
    if (err.message === 'Origin not allowed by CORS') {
      return res.status(403).json({ error: 'Cross-origin access denied.' });
    }
    return res.status(500).json({ error: 'Internal server error.' });
  });

  const io = new SocketIOServer(server, {
    cors: {
      origin: corsOriginCheck,
      methods: ['GET', 'POST'],
      credentials: true
    }
  });
  setupChatSocket(io);

  return { app, server, io };
}

const isDirectRun = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectRun) {
  const { server } = createRakshaServer();
  initDatabase()
    .then(() => {
      startEmailRetryWorker();
      server.listen(env.PORT, () => {
        console.log(`[R.A.K.S.H.A Backend] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
      });
    })
    .catch((err) => {
      console.error('[Startup Failed]', redactError(err));
      process.exit(1);
    });
}
