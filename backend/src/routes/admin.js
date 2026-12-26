import crypto from 'node:crypto';
import express from 'express';
import { env, redactError } from '../config/env.js';
import { getFreeTierStatus } from '../services/freeTierGuard.js';
import { getDbMode, store } from '../db/store.js';
import { clearRoleSession, issueRoleSession, loginLimiter, requireAuth } from '../middleware/auth.js';
import { cleanString } from '../middleware/sanitize.js';

const router = express.Router();

function timingSafeAdminCheck(username, password) {
  if (!env.ADMIN_PASSWORD || !username || !password) return false;
  const uOk = username === env.ADMIN_USERNAME;
  const h1 = crypto.createHash('sha256').update(String(password)).digest();
  const h2 = crypto.createHash('sha256').update(String(env.ADMIN_PASSWORD)).digest();
  return uOk && crypto.timingSafeEqual(h1, h2);
}

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const username = cleanString(req.body?.username, 80);
    const password = String(req.body?.password || '');

    if (!env.ADMIN_PASSWORD) {
      return res.status(503).json({ error: 'Admin password is not configured on the server.' });
    }

    if (!timingSafeAdminCheck(username, password)) {
      await store.createAuditLog({
        actorRole: 'admin',
        actorId: username || 'unknown',
        actorName: username || 'unknown',
        action: 'ADMIN_LOGIN_FAILED',
        summary: 'Failed admin login attempt.'
      });
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const { csrfToken } = issueRoleSession(res, { role: 'admin', sub: 'admin', username });
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: username,
      actorName: username,
      action: 'ADMIN_LOGIN_SUCCESS',
      summary: `Admin ${username} authenticated.`
    });

    return res.json({ authenticated: true, username, csrfToken });
  } catch (err) {
    console.error('[Admin Login Error]', redactError(err));
    return res.status(500).json({ error: 'Login failed.' });
  }
});

router.get('/session', requireAuth('admin'), (req, res) => {
  return res.json({ authenticated: true, username: req.admin.username });
});

router.post('/logout', async (req, res) => {
  try {
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: env.ADMIN_USERNAME,
      actorName: env.ADMIN_USERNAME,
      action: 'ADMIN_LOGOUT',
      summary: 'Admin logged out and session token revoked.'
    });
    await clearRoleSession(req, res, 'admin');
    return res.json({ ok: true });
  } catch (err) {
    console.error('[Admin Logout Error]', redactError(err));
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

router.get('/stats', requireAuth('admin'), async (_req, res) => {
  try {
    const [{ complaints, totalCount }, agents, associates, analytics, waitingChats, auditRes] = await Promise.all([
      store.listAllComplaints(500),
      store.listAgents(),
      store.listAssociates(),
      store.getAnalyticsAggregates(14),
      store.listWaitingChats(),
      store.queryAuditLogs({ page: 1, limit: 8 })
    ]);

    const byStatus = {
      'Pending Review': 0,
      'Under Investigation': 0,
      'Filed with Portal': 0,
      Resolved: 0
    };
    let criticalCount = 0;
    let minorCases = 0;
    let humanReviewPending = 0;

    // 14-day real complaint intake histogram
    const trendMap = new Map();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86400 * 1000).toISOString().slice(0, 10);
      trendMap.set(d, 0);
    }

    for (const c of complaints) {
      if (c.status in byStatus) byStatus[c.status] += 1;
      if (c.automation?.priorityLevel === 'Critical') criticalCount += 1;
      if (c.isMinor) minorCases += 1;
      if (c.safeguards?.requiresHumanReview && !c.safeguards?.humanReviewedAt) {
        humanReviewPending += 1;
      }
      const day = new Date(c.submittedAt).toISOString().slice(0, 10);
      if (trendMap.has(day)) trendMap.set(day, trendMap.get(day) + 1);
    }

    return res.json({
      dbMode: getDbMode(),
      totalCases: totalCount,
      byStatus,
      criticalCount,
      minorCases,
      humanReviewPending,
      activeAgents: agents.filter((a) => !a.isLeadership && a.active !== false).length,
      associatesCount: associates.length,
      visitsLast14Days: analytics.totalVisits,
      waitingChats: waitingChats.length,
      dailyIntakeTrend: Array.from(trendMap.entries()).map(([date, count]) => ({ date, count })),
      recentActivity: auditRes.logs
    });
  } catch (err) {
    console.error('[Admin Stats Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load dashboard metrics.' });
  }
});

router.get('/audit-logs', requireAuth('admin'), async (req, res) => {
  try {
    const action = cleanString(req.query.action, 80);
    const actorRole = cleanString(req.query.actorRole, 20);
    const search = cleanString(req.query.search, 100);
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);

    const data = await store.queryAuditLogs({ action, actorRole, search, page, limit });
    return res.json(data);
  } catch (err) {
    console.error('[Audit Logs Error]', redactError(err));
    return res.status(500).json({ error: 'Could not fetch audit logs.' });
  }
});

router.get('/archives', requireAuth('admin'), async (_req, res) => {
  try {
    const list = await store.listArchiveSnapshots();
    return res.json(list);
  } catch (err) {
    console.error('[Archives Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load purge archive snapshots.' });
  }
});

router.get('/settings', requireAuth('admin'), async (_req, res) => {
  try {
    const settings = await store.getSettings();
    return res.json({
      ...settings,
      security: {
        httpOnlyCookies: true,
        csrfProtection: true,
        cookieSameSite: env.COOKIE_SAMESITE,
        cookieSecure: env.COOKIE_SECURE,
        dbMode: getDbMode(),
        aiProvider: env.GEMINI_API_KEY ? 'gemini' : env.GROQ_API_KEY ? 'groq' : 'built-in-multilingual',
        emailProvider: env.BREVO_API_KEY ? 'brevo' : 'console-dev',
        paidServicesEnabled: false,
        smsOtpEnabled: false,
        freeTierStatus: getFreeTierStatus()
      }
    });
  } catch (err) {
    console.error('[Get Settings Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load settings.' });
  }
});

router.patch('/settings', requireAuth('admin'), async (req, res) => {
  try {
    const updated = await store.updateSettings(req.body || {}, req.admin.username);
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'SETTINGS_UPDATED',
      targetType: 'settings',
      targetId: 'default',
      summary: `Updated platform safeguarding & retention settings.`,
      metadata: {
        requireHumanReviewForMinor: updated.requireHumanReviewForMinor,
        requireHumanReviewForUrgent: updated.requireHumanReviewForUrgent,
        autoAssignEnabled: updated.autoAssignEnabled,
        locationRetentionDays: updated.locationRetentionDays
      }
    });
    return res.json(updated);
  } catch (err) {
    console.error('[Update Settings Error]', redactError(err));
    return res.status(500).json({ error: 'Could not update settings.' });
  }
});

export default router;
