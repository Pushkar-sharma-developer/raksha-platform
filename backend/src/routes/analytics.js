import crypto from 'node:crypto';
import express from 'express';
import { env, redactError } from '../config/env.js';
import { store } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { cleanString, hashIdentifier } from '../middleware/sanitize.js';

const router = express.Router();

function timingSafeAdminPassCheck(candidate) {
  if (!env.ADMIN_PASSWORD || !candidate) return false;
  const h1 = crypto.createHash('sha256').update(String(candidate)).digest();
  const h2 = crypto.createHash('sha256').update(String(env.ADMIN_PASSWORD)).digest();
  return crypto.timingSafeEqual(h1, h2);
}

// Privacy-safe page analytics: derives city/region ONLY from proxy headers if provided, hashes visitor token, NEVER stores raw IP or email
router.post('/visit', async (req, res) => {
  try {
    const city = cleanString(
      req.headers['cf-ipcity'] || req.headers['x-vercel-ip-city'] || req.headers['x-geo-city'] || '',
      80
    );
    const region = cleanString(
      req.headers['cf-region'] || req.headers['x-vercel-ip-country-region'] || req.headers['x-geo-region'] || '',
      80
    );
    const visitorId = cleanString(req.body?.visitorId, 80);
    const visitPath = cleanString(req.body?.path || '/', 200);

    await store.logVisit({
      city: city || null,
      region: region || null,
      visitorHash: visitorId ? hashIdentifier(visitorId) : null,
      path: visitPath
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('[Visit Log Error]', redactError(err));
    return res.status(500).json({ error: 'Could not log visit.' });
  }
});

// Strictly opt-in precise GPS location with explicit consent flag + retention limit
router.post('/location', async (req, res) => {
  try {
    if (req.body?.consentConfirmed !== true) {
      return res.status(400).json({ error: 'Explicit user consent confirmation is required.' });
    }
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    const accuracy = Math.max(0, Math.min(100000, Number(req.body?.accuracy || 0)));
    const visitPath = cleanString(req.body?.path || '/', 200);
    const purpose = cleanString(req.body?.purpose || 'Regional Support Mapping', 120);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ error: 'Invalid coordinates.' });
    }

    const settings = await store.getSettings();
    await store.logPreciseLocation(
      { latitude, longitude, accuracy, path: visitPath, purpose },
      settings.locationRetentionDays || env.LOCATION_RETENTION_DAYS
    );

    return res.json({ ok: true });
  } catch (err) {
    console.error('[Location Log Error]', redactError(err));
    return res.status(500).json({ error: 'Could not store location.' });
  }
});

router.get('/visits', requireAuth('admin'), async (req, res) => {
  try {
    const days = Number(req.query.days || 14);
    const summary = await store.getAnalyticsAggregates(days);
    return res.json(summary);
  } catch (err) {
    console.error('[Get Visits Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load analytics.' });
  }
});

// Restricted access: requires explicit legitimate purpose string & logs access in Audit Trail
router.get('/locations', requireAuth('admin'), async (req, res) => {
  try {
    const purpose = cleanString(req.query.purpose, 160);
    if (purpose.length < 5) {
      return res.status(400).json({ error: 'A legitimate access purpose (min 5 characters) is required to view precise location records.' });
    }

    const list = await store.listPreciseLocations();
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'LOCATION_RECORDS_ACCESSED',
      targetType: 'precise_location',
      targetId: `count:${list.length}`,
      summary: `Accessed ${list.length} consented location record(s). Purpose: ${purpose}`
    });

    return res.json(list);
  } catch (err) {
    console.error('[Get Locations Error]', redactError(err));
    return res.status(500).json({ error: 'Could not load locations.' });
  }
});

router.delete('/locations/expired', requireAuth('admin'), async (req, res) => {
  try {
    const deleted = await store.purgeExpiredLocations();
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'LOCATION_RETENTION_PURGED',
      targetType: 'precise_location',
      targetId: `deleted:${deleted}`,
      summary: `Purged ${deleted} expired location record(s).`
    });
    return res.json({ ok: true, deleted });
  } catch (err) {
    console.error('[Purge Expired Locations Error]', redactError(err));
    return res.status(500).json({ error: 'Could not purge expired locations.' });
  }
});

router.delete('/locations/all', requireAuth('admin'), async (req, res) => {
  try {
    const password = String(req.body?.password || '');
    if (!timingSafeAdminPassCheck(password)) {
      return res.status(403).json({ error: 'Admin password verification required.' });
    }
    const deleted = await store.purgeAllLocations();
    await store.createAuditLog({
      actorRole: 'admin',
      actorId: req.admin.username,
      actorName: req.admin.username,
      action: 'LOCATION_ALL_WIPED',
      targetType: 'precise_location',
      targetId: `deleted:${deleted}`,
      summary: `Cleared all ${deleted} location record(s) manually.`
    });
    return res.json({ ok: true, deleted });
  } catch (err) {
    console.error('[Wipe Locations Error]', redactError(err));
    return res.status(500).json({ error: 'Could not clear location records.' });
  }
});

export default router;
