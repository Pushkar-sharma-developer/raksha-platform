import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env, sanitizeAuditMetadata } from '../config/env.js';
import {
  AgentModel,
  ArchiveSnapshotModel,
  AssociateModel,
  AuditLogModel,
  ChatSessionModel,
  ComplaintModel,
  EmailQueueModel,
  PlatformSettingsModel,
  PreciseLocationModel,
  RevokedTokenModel,
  UserModel,
  VisitModel
} from './models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let dataDir = path.resolve(__dirname, '../../.data');
let dataFile = path.join(dataDir, 'db.json');

let mode = 'local'; // 'mongodb' | 'local'
let localDb = createEmptyLocalDb();

function createEmptyLocalDb() {
  return {
    users: [],
    agents: [],
    associates: [],
    complaints: [],
    chatSessions: [],
    emailQueue: [],
    visits: [],
    preciseLocations: [],
    revokedTokens: [],
    auditLogs: [],
    archiveSnapshots: [],
    settings: {
      _id: 'default',
      requireHumanReviewForMinor: true,
      requireHumanReviewForUrgent: true,
      locationRetentionDays: env.LOCATION_RETENTION_DAYS,
      autoAssignEnabled: true,
      updatedBy: 'system',
      updatedAt: new Date().toISOString()
    }
  };
}

export function configureDataDir(customDir) {
  dataDir = path.resolve(customDir);
  dataFile = path.join(dataDir, 'db.json');
  localDb = createEmptyLocalDb();
}

function newId() {
  return crypto.randomBytes(12).toString('hex');
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

async function saveLocal() {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(dataFile, JSON.stringify(localDb, null, 2), 'utf8');
}

async function loadLocal() {
  try {
    const raw = await fs.readFile(dataFile, 'utf8');
    const parsed = JSON.parse(raw);
    const empty = createEmptyLocalDb();
    localDb = {
      ...empty,
      ...parsed,
      settings: { ...empty.settings, ...(parsed.settings || {}) }
    };
  } catch {
    await saveLocal();
  }
}

async function seedDefaultLeadership() {
  const existing = await store.listAgents();
  if (existing.length > 0) return;

  await store.createAgent({
    name: 'Pushkar Sharma',
    role: 'Founder & CEO · IBR Achiever',
    bio: 'Founder of R.A.K.S.H.A (Reporting Assistance for Kids, Survivors, Harassment & Abuse) and India Book of Records (IBR) Achiever. Built R.A.K.S.H.A so anyone facing online harassment, blackmail, or image abuse has a safe, human, multilingual space to report without fear.',
    languages: ['Hindi', 'English', 'Hinglish'],
    specialty: 'Survivor Support, Cyber Crime Portal Assistance & Platform Escalation',
    isLeadership: true,
    photoUrl: '',
    username: null,
    passwordHash: null,
    active: true
  });

  await store.createAgent({
    name: 'Harsh Sharma',
    role: 'Co-Founder',
    bio: 'Co-Founder at R.A.K.S.H.A supporting operational safety, survivor outreach, and awareness partnerships across India.',
    languages: ['Hindi', 'English'],
    specialty: 'Operations & Outreach',
    isLeadership: true,
    photoUrl: '',
    username: null,
    passwordHash: null,
    active: true
  });
}

export async function initDatabase({ skipConnect = false } = {}) {
  if (!skipConnect && env.MONGODB_URI) {
    try {
      await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
      mode = 'mongodb';
      console.log('[DB] Connected to MongoDB Atlas');
      await seedDefaultLeadership();
      return;
    } catch (err) {
      console.error('[DB] MongoDB connection failed, falling back to local JSON store:', err.message);
    }
  }
  mode = 'local';
  await loadLocal();
  await seedDefaultLeadership();
  console.log(`[DB] Using local JSON store at ${dataFile}`);
}

export function getDbMode() {
  return mode;
}

export const store = {
  // ---------------- TOKEN REVOCATION ----------------
  async revokeToken(jti, expiresAt) {
    if (!jti) return;
    const expIso = expiresAt ? new Date(expiresAt).toISOString() : new Date(Date.now() + 86400 * 1000).toISOString();
    if (mode === 'mongodb') {
      await RevokedTokenModel.updateOne({ jti }, { $set: { jti, expiresAt: new Date(expIso) } }, { upsert: true });
      return;
    }
    const now = Date.now();
    localDb.revokedTokens = localDb.revokedTokens.filter((t) => new Date(t.expiresAt).getTime() > now);
    if (!localDb.revokedTokens.some((t) => t.jti === jti)) {
      localDb.revokedTokens.push({ jti, expiresAt: expIso });
      await saveLocal();
    }
  },

  async isTokenRevoked(jti) {
    if (!jti) return false;
    if (mode === 'mongodb') {
      const found = await RevokedTokenModel.findOne({ jti }).lean();
      return Boolean(found);
    }
    return localDb.revokedTokens.some((t) => t.jti === jti && new Date(t.expiresAt).getTime() > Date.now());
  },

  // ---------------- AUDIT LOGS ----------------
  async createAuditLog({ actorRole, actorId = 'system', actorName = 'System', action, targetType = '', targetId = '', summary = '', metadata = {} }) {
    const entry = {
      actorRole,
      actorId: String(actorId || 'system'),
      actorName: String(actorName || 'System').slice(0, 120),
      action: String(action).slice(0, 80),
      targetType: String(targetType || '').slice(0, 50),
      targetId: String(targetId || '').slice(0, 80),
      summary: String(summary || '').slice(0, 300),
      metadata: sanitizeAuditMetadata(metadata),
      createdAt: new Date().toISOString()
    };
    if (mode === 'mongodb') {
      await AuditLogModel.create(entry);
      return entry;
    }
    localDb.auditLogs.unshift({ _id: newId(), ...entry });
    if (localDb.auditLogs.length > 2000) localDb.auditLogs = localDb.auditLogs.slice(0, 2000);
    await saveLocal();
    return entry;
  },

  async queryAuditLogs({ action = '', actorRole = '', search = '', page = 1, limit = 25 } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 25));
    const skip = (safePage - 1) * safeLimit;

    if (mode === 'mongodb') {
      const filter = {};
      if (action) filter.action = action;
      if (actorRole) filter.actorRole = actorRole;
      if (search) {
        const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ summary: re }, { targetId: re }, { actorName: re }, { action: re }];
      }
      const [logs, totalCount] = await Promise.all([
        AuditLogModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
        AuditLogModel.countDocuments(filter)
      ]);
      return {
        logs: logs.map((l) => ({ ...l, _id: String(l._id) })),
        totalCount,
        page: safePage,
        totalPages: Math.max(1, Math.ceil(totalCount / safeLimit))
      };
    }

    const q = search.trim().toLowerCase();
    const filtered = localDb.auditLogs.filter((l) => {
      if (action && l.action !== action) return false;
      if (actorRole && l.actorRole !== actorRole) return false;
      if (q) {
        const hay = `${l.action} ${l.actorName} ${l.targetId} ${l.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      logs: clone(filtered.slice(skip, skip + safeLimit)),
      totalCount: filtered.length,
      page: safePage,
      totalPages: Math.max(1, Math.ceil(filtered.length / safeLimit))
    };
  },

  // ---------------- ARCHIVE SNAPSHOTS ----------------
  async createArchiveSnapshot(snapshot) {
    const doc = {
      ...snapshot,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + env.CASE_ARCHIVE_RETENTION_DAYS * 86400 * 1000).toISOString()
    };
    if (mode === 'mongodb') {
      const created = await ArchiveSnapshotModel.create(doc);
      return { ...created.toObject(), _id: String(created._id) };
    }
    const created = { _id: newId(), ...doc };
    localDb.archiveSnapshots.unshift(created);
    if (localDb.archiveSnapshots.length > 50) localDb.archiveSnapshots = localDb.archiveSnapshots.slice(0, 50);
    await saveLocal();
    return clone(created);
  },

  async listArchiveSnapshots() {
    if (mode === 'mongodb') {
      const list = await ArchiveSnapshotModel.find({}, { redactedCases: 0 }).sort({ createdAt: -1 }).limit(20).lean();
      return list.map((s) => ({ ...s, _id: String(s._id) }));
    }
    return localDb.archiveSnapshots.slice(0, 20).map(({ redactedCases, ...rest }) => clone(rest));
  },

  // ---------------- PLATFORM SETTINGS ----------------
  async getSettings() {
    if (mode === 'mongodb') {
      let doc = await PlatformSettingsModel.findById('default').lean();
      if (!doc) {
        doc = (await PlatformSettingsModel.create({ _id: 'default', locationRetentionDays: env.LOCATION_RETENTION_DAYS })).toObject();
      }
      return doc;
    }
    return clone(localDb.settings);
  },

  async updateSettings(patch, actorName) {
    const cleanPatch = {
      ...(patch.requireHumanReviewForMinor !== undefined && {
        requireHumanReviewForMinor: Boolean(patch.requireHumanReviewForMinor)
      }),
      ...(patch.requireHumanReviewForUrgent !== undefined && {
        requireHumanReviewForUrgent: Boolean(patch.requireHumanReviewForUrgent)
      }),
      ...(patch.autoAssignEnabled !== undefined && { autoAssignEnabled: Boolean(patch.autoAssignEnabled) }),
      ...(patch.locationRetentionDays !== undefined && {
        locationRetentionDays: Math.max(1, Math.min(90, Number(patch.locationRetentionDays) || 30))
      }),
      updatedBy: actorName || 'admin',
      updatedAt: new Date().toISOString()
    };

    if (mode === 'mongodb') {
      const doc = await PlatformSettingsModel.findByIdAndUpdate(
        'default',
        { $set: cleanPatch },
        { upsert: true, new: true }
      ).lean();
      return doc;
    }
    localDb.settings = { ...localDb.settings, ...cleanPatch };
    await saveLocal();
    return clone(localDb.settings);
  },

  // ---------------- USERS ----------------
  async findUserByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (mode === 'mongodb') {
      const doc = await UserModel.findOne({ email: clean }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const u = localDb.users.find((x) => x.email === clean);
    return u ? clone(u) : null;
  },

  async findUserById(id) {
    if (!id) return null;
    if (mode === 'mongodb') {
      const doc = await UserModel.findById(id).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const u = localDb.users.find((x) => x._id === String(id));
    return u ? clone(u) : null;
  },

  async listUsersMap() {
    if (mode === 'mongodb') {
      const list = await UserModel.find({}, { email: 1, name: 1 }).lean();
      return new Map(list.map((u) => [String(u._id), { _id: String(u._id), email: u.email, name: u.name }]));
    }
    return new Map(localDb.users.map((u) => [u._id, { _id: u._id, email: u.email, name: u.name }]));
  },

  async upsertUser(data) {
    const cleanEmail = String(data.email || '').trim().toLowerCase();
    if (mode === 'mongodb') {
      const doc = await UserModel.findOneAndUpdate(
        { email: cleanEmail },
        { $set: { ...data, email: cleanEmail } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      ).lean();
      return { ...doc, _id: String(doc._id) };
    }
    const idx = localDb.users.findIndex((u) => u.email === cleanEmail);
    if (idx >= 0) {
      localDb.users[idx] = { ...localDb.users[idx], ...data, email: cleanEmail };
      await saveLocal();
      return clone(localDb.users[idx]);
    }
    const created = {
      _id: newId(),
      name: data.name || '',
      email: cleanEmail,
      passwordHash: data.passwordHash,
      verified: Boolean(data.verified),
      otpHash: data.otpHash || null,
      otpExpiresAt: data.otpExpiresAt || null,
      otpPurpose: data.otpPurpose || null,
      preferredLanguage: data.preferredLanguage || 'en',
      sessionInvalidBefore: 0,
      createdAt: new Date().toISOString()
    };
    localDb.users.push(created);
    await saveLocal();
    return clone(created);
  },

  async updateUserById(id, patch) {
    if (mode === 'mongodb') {
      const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const idx = localDb.users.findIndex((u) => u._id === String(id));
    if (idx < 0) return null;
    localDb.users[idx] = { ...localDb.users[idx], ...patch };
    await saveLocal();
    return clone(localDb.users[idx]);
  },

  async deleteUserAndData(userId) {
    if (mode === 'mongodb') {
      await ComplaintModel.deleteMany({ submittedByUserId: userId });
      const res = await UserModel.findByIdAndDelete(userId);
      return Boolean(res);
    }
    const before = localDb.users.length;
    localDb.complaints = localDb.complaints.filter((c) => c.submittedByUserId !== String(userId));
    localDb.users = localDb.users.filter((u) => u._id !== String(userId));
    await saveLocal();
    return localDb.users.length < before;
  },

  // ---------------- COMPLAINTS ----------------
  async createComplaint(data) {
    if (mode === 'mongodb') {
      const doc = await ComplaintModel.create(data);
      const obj = doc.toObject();
      return {
        ...obj,
        _id: String(obj._id),
        submittedByUserId: obj.submittedByUserId ? String(obj.submittedByUserId) : null,
        assignedAgentId: obj.assignedAgentId ? String(obj.assignedAgentId) : null
      };
    }
    const created = {
      _id: newId(),
      ...data,
      submittedAt: data.submittedAt || new Date().toISOString(),
      updatedAt: data.updatedAt || new Date().toISOString()
    };
    localDb.complaints.push(created);
    await saveLocal();
    return clone(created);
  },

  async findComplaintByRef(refId) {
    const cleanRef = String(refId || '').trim().toUpperCase();
    if (mode === 'mongodb') {
      const doc = await ComplaintModel.findOne({ refId: cleanRef }).lean();
      return doc
        ? {
            ...doc,
            _id: String(doc._id),
            submittedByUserId: doc.submittedByUserId ? String(doc.submittedByUserId) : null,
            assignedAgentId: doc.assignedAgentId ? String(doc.assignedAgentId) : null
          }
        : null;
    }
    const found = localDb.complaints.find((c) => c.refId === cleanRef);
    return found ? clone(found) : null;
  },

  async listComplaintsByUser(userId) {
    if (mode === 'mongodb') {
      const list = await ComplaintModel.find({ submittedByUserId: userId }).sort({ submittedAt: -1 }).lean();
      return list.map((c) => ({
        ...c,
        _id: String(c._id),
        submittedByUserId: c.submittedByUserId ? String(c.submittedByUserId) : null,
        assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null
      }));
    }
    return clone(
      localDb.complaints
        .filter((c) => c.submittedByUserId === String(userId))
        .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
    );
  },

  async listComplaintsByAgent(agentId) {
    if (mode === 'mongodb') {
      const list = await ComplaintModel.find({ assignedAgentId: agentId }).sort({ submittedAt: -1 }).lean();
      return list.map((c) => ({
        ...c,
        _id: String(c._id),
        submittedByUserId: c.submittedByUserId ? String(c.submittedByUserId) : null,
        assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null
      }));
    }
    return clone(
      localDb.complaints
        .filter((c) => c.assignedAgentId === String(agentId))
        .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
    );
  },

  async listOpenAssignmentLoads() {
    if (mode === 'mongodb') {
      const list = await ComplaintModel.find({
        status: { $ne: 'Resolved' },
        assignedAgentId: { $ne: null }
      })
        .select({ assignedAgentId: 1, status: 1, _id: 0 })
        .lean();
      return list.map((c) => ({
        assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null,
        status: c.status
      }));
    }
    return localDb.complaints
      .filter((c) => c.status !== 'Resolved' && c.assignedAgentId)
      .map((c) => ({ assignedAgentId: c.assignedAgentId, status: c.status }));
  },

  async listAllComplaints(limit = 500) {
    if (mode === 'mongodb') {
      const [list, totalCount] = await Promise.all([
        ComplaintModel.find({}).sort({ submittedAt: -1 }).limit(limit).lean(),
        ComplaintModel.countDocuments({})
      ]);
      return {
        complaints: list.map((c) => ({
          ...c,
          _id: String(c._id),
          submittedByUserId: c.submittedByUserId ? String(c.submittedByUserId) : null,
          assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null
        })),
        totalCount
      };
    }
    const sorted = [...localDb.complaints].sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
    return {
      complaints: clone(sorted.slice(0, limit)),
      totalCount: sorted.length
    };
  },

  async queryComplaints({
    search = '',
    status = '',
    priority = '',
    incidentType = '',
    isMinor = '',
    dateFrom = '',
    dateTo = '',
    page = 1,
    limit = 20
  } = {}) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;

    if (mode === 'mongodb') {
      const filter = {};
      if (status) filter.status = status;
      if (priority) filter['automation.priorityLevel'] = priority;
      if (incidentType) filter.incidentType = incidentType;
      if (isMinor === 'true') filter.isMinor = true;
      if (dateFrom || dateTo) {
        filter.submittedAt = {};
        if (dateFrom) filter.submittedAt.$gte = new Date(dateFrom);
        if (dateTo) {
          const end = new Date(dateTo);
          end.setHours(23, 59, 59, 999);
          filter.submittedAt.$lte = end;
        }
      }
      if (search) {
        const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ refId: re }, { platform: re }, { incidentType: re }];
      }

      const [list, totalCount] = await Promise.all([
        ComplaintModel.find(filter).sort({ submittedAt: -1 }).skip(skip).limit(safeLimit).lean(),
        ComplaintModel.countDocuments(filter)
      ]);
      return {
        complaints: list.map((c) => ({
          ...c,
          _id: String(c._id),
          submittedByUserId: c.submittedByUserId ? String(c.submittedByUserId) : null,
          assignedAgentId: c.assignedAgentId ? String(c.assignedAgentId) : null
        })),
        totalCount,
        page: safePage,
        totalPages: Math.max(1, Math.ceil(totalCount / safeLimit))
      };
    }

    const q = search.trim().toLowerCase();
    const fromTs = dateFrom ? new Date(dateFrom).getTime() : null;
    const toTs = dateTo ? new Date(dateTo).setHours(23, 59, 59, 999) : null;

    const filtered = [...localDb.complaints]
      .filter((c) => {
        if (status && c.status !== status) return false;
        if (priority && c.automation?.priorityLevel !== priority) return false;
        if (incidentType && c.incidentType !== incidentType) return false;
        if (isMinor === 'true' && !c.isMinor) return false;
        const ts = new Date(c.submittedAt).getTime();
        if (fromTs && ts < fromTs) return false;
        if (toTs && ts > toTs) return false;
        if (q) {
          const hay = `${c.refId} ${c.platform || ''} ${c.incidentType}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));

    return {
      complaints: clone(filtered.slice(skip, skip + safeLimit)),
      totalCount: filtered.length,
      page: safePage,
      totalPages: Math.max(1, Math.ceil(filtered.length / safeLimit))
    };
  },

  async updateComplaintByRef(refId, patch) {
    const cleanRef = String(refId || '').trim().toUpperCase();
    const updateData = { ...patch, updatedAt: new Date().toISOString() };
    if (mode === 'mongodb') {
      const doc = await ComplaintModel.findOneAndUpdate({ refId: cleanRef }, { $set: updateData }, { new: true }).lean();
      return doc
        ? {
            ...doc,
            _id: String(doc._id),
            submittedByUserId: doc.submittedByUserId ? String(doc.submittedByUserId) : null,
            assignedAgentId: doc.assignedAgentId ? String(doc.assignedAgentId) : null
          }
        : null;
    }
    const idx = localDb.complaints.findIndex((c) => c.refId === cleanRef);
    if (idx < 0) return null;
    localDb.complaints[idx] = { ...localDb.complaints[idx], ...updateData };
    await saveLocal();
    return clone(localDb.complaints[idx]);
  },

  async deleteComplaintByRef(refId) {
    const cleanRef = String(refId || '').trim().toUpperCase();
    if (mode === 'mongodb') {
      const res = await ComplaintModel.findOneAndDelete({ refId: cleanRef });
      return Boolean(res);
    }
    const before = localDb.complaints.length;
    localDb.complaints = localDb.complaints.filter((c) => c.refId !== cleanRef);
    await saveLocal();
    return localDb.complaints.length < before;
  },

  async purgeComplaints(onlyUnreviewed = true, { reason = '', performedBy = 'admin' } = {}) {
    let targetCases = [];
    if (mode === 'mongodb') {
      const filter = onlyUnreviewed ? { status: 'Pending Review' } : {};
      targetCases = await ComplaintModel.find(filter, { refId: 1, incidentType: 1, status: 1, submittedAt: 1, isMinor: 1 }).lean();
      if (targetCases.length > 0) {
        await store.createArchiveSnapshot({
          type: onlyUnreviewed ? 'purge_unreviewed' : 'purge_all',
          deletedCount: targetCases.length,
          reason,
          performedBy,
          redactedCases: targetCases.map((c) => ({
            refId: c.refId,
            incidentType: c.incidentType,
            status: c.status,
            isMinor: Boolean(c.isMinor),
            submittedAt: c.submittedAt
          }))
        });
      }
      const res = await ComplaintModel.deleteMany(filter);
      return res.deletedCount || 0;
    }

    targetCases = onlyUnreviewed
      ? localDb.complaints.filter((c) => c.status === 'Pending Review')
      : [...localDb.complaints];

    if (targetCases.length > 0) {
      await store.createArchiveSnapshot({
        type: onlyUnreviewed ? 'purge_unreviewed' : 'purge_all',
        deletedCount: targetCases.length,
        reason,
        performedBy,
        redactedCases: targetCases.map((c) => ({
          refId: c.refId,
          incidentType: c.incidentType,
          status: c.status,
          isMinor: Boolean(c.isMinor),
          submittedAt: c.submittedAt
        }))
      });
    }

    const before = localDb.complaints.length;
    localDb.complaints = onlyUnreviewed
      ? localDb.complaints.filter((c) => c.status !== 'Pending Review')
      : [];
    await saveLocal();
    return before - localDb.complaints.length;
  },

  // ---------------- AGENTS ----------------
  async listAgents() {
    if (mode === 'mongodb') {
      const list = await AgentModel.find({}).sort({ isLeadership: -1, createdAt: 1 }).lean();
      return list.map((a) => ({ ...a, _id: String(a._id) }));
    }
    return clone([...localDb.agents].sort((a, b) => Number(b.isLeadership) - Number(a.isLeadership)));
  },

  async findAgentByUsername(username) {
    const clean = String(username || '').trim().toLowerCase();
    if (!clean) return null;
    if (mode === 'mongodb') {
      const doc = await AgentModel.findOne({ username: clean }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const found = localDb.agents.find((a) => a.username === clean);
    return found ? clone(found) : null;
  },

  async findAgentById(id) {
    if (!id) return null;
    if (mode === 'mongodb') {
      const doc = await AgentModel.findById(id).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const found = localDb.agents.find((a) => a._id === String(id));
    return found ? clone(found) : null;
  },

  async createAgent(data) {
    if (mode === 'mongodb') {
      const payload = { ...data };
      if (!payload.username) delete payload.username;
      const doc = await AgentModel.create(payload);
      const obj = doc.toObject();
      return { ...obj, _id: String(obj._id) };
    }
    const created = {
      _id: newId(),
      name: data.name,
      role: data.role || 'Support Agent',
      gender: data.gender || 'unspecified',
      bio: data.bio || '',
      languages: data.languages || ['English', 'Hindi'],
      specialty: data.specialty || 'Cyber Harassment & Portal Filing',
      isLeadership: Boolean(data.isLeadership),
      photoUrl: data.photoUrl || '',
      username: data.username ? String(data.username).toLowerCase() : null,
      passwordHash: data.passwordHash || null,
      active: data.active !== false,
      sessionInvalidBefore: 0,
      createdAt: new Date().toISOString()
    };
    localDb.agents.push(created);
    await saveLocal();
    return clone(created);
  },

  async updateAgent(id, patch) {
    if (mode === 'mongodb') {
      const doc = await AgentModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const idx = localDb.agents.findIndex((a) => a._id === String(id));
    if (idx < 0) return null;
    localDb.agents[idx] = { ...localDb.agents[idx], ...patch };
    await saveLocal();
    return clone(localDb.agents[idx]);
  },

  async deleteAgent(id) {
    if (mode === 'mongodb') {
      await ComplaintModel.updateMany({ assignedAgentId: id }, { $set: { assignedAgentId: null } });
      const res = await AgentModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = localDb.agents.length;
    localDb.agents = localDb.agents.filter((a) => a._id !== String(id));
    localDb.complaints = localDb.complaints.map((c) =>
      c.assignedAgentId === String(id) ? { ...c, assignedAgentId: null } : c
    );
    await saveLocal();
    return localDb.agents.length < before;
  },

  // ---------------- ASSOCIATES ----------------
  async listAssociates() {
    if (mode === 'mongodb') {
      const list = await AssociateModel.find({}).sort({ createdAt: -1 }).lean();
      return list.map((a) => ({ ...a, _id: String(a._id) }));
    }
    return clone(localDb.associates);
  },

  async findAssociateById(id) {
    if (mode === 'mongodb') {
      const doc = await AssociateModel.findById(id).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const found = localDb.associates.find((a) => a._id === String(id));
    return found ? clone(found) : null;
  },

  async createAssociate(data) {
    if (mode === 'mongodb') {
      const doc = await AssociateModel.create(data);
      const obj = doc.toObject();
      return { ...obj, _id: String(obj._id) };
    }
    const created = { _id: newId(), ...data, createdAt: new Date().toISOString() };
    localDb.associates.unshift(created);
    await saveLocal();
    return clone(created);
  },

  async updateAssociate(id, patch) {
    if (mode === 'mongodb') {
      const doc = await AssociateModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const idx = localDb.associates.findIndex((a) => a._id === String(id));
    if (idx < 0) return null;
    localDb.associates[idx] = { ...localDb.associates[idx], ...patch };
    await saveLocal();
    return clone(localDb.associates[idx]);
  },

  async deleteAssociate(id) {
    if (mode === 'mongodb') {
      const res = await AssociateModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = localDb.associates.length;
    localDb.associates = localDb.associates.filter((a) => a._id !== String(id));
    await saveLocal();
    return localDb.associates.length < before;
  },

  // ---------------- CHAT SESSIONS ----------------
  async findChatSession(sessionId) {
    if (mode === 'mongodb') {
      return ChatSessionModel.findOne({ sessionId }).lean();
    }
    const s = localDb.chatSessions.find((x) => x.sessionId === sessionId);
    return s ? clone(s) : null;
  },

  async createOrReopenChat(sessionId, language = 'en') {
    if (mode === 'mongodb') {
      const existing = await ChatSessionModel.findOne({ sessionId }).lean();
      const reopenedAfterClose = existing?.status === 'closed';
      const setPayload = {
        status: 'waiting',
        language,
        assignedByRole: null,
        assignedStaffKey: null,
        assignedAgentId: null,
        assignedAgentName: null,
        updatedAt: new Date()
      };
      if (reopenedAfterClose) {
        setPayload.adminNotifiedAt = null;
      }
      const doc = await ChatSessionModel.findOneAndUpdate(
        { sessionId },
        {
          $set: setPayload,
          $setOnInsert: { sessionId, createdAt: new Date(), messages: [], adminNotifiedAt: null }
        },
        { upsert: true, new: true }
      ).lean();
      return doc;
    }
    let s = localDb.chatSessions.find((x) => x.sessionId === sessionId);
    if (!s) {
      s = {
        _id: newId(),
        sessionId,
        language,
        status: 'waiting',
        assignedByRole: null,
        assignedStaffKey: null,
        assignedAgentId: null,
        assignedAgentName: null,
        adminNotifiedAt: null,
        messages: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      localDb.chatSessions.push(s);
    } else {
      if (s.status === 'closed') {
        s.adminNotifiedAt = null;
      }
      s.status = 'waiting';
      s.language = language || s.language;
      s.assignedByRole = null;
      s.assignedStaffKey = null;
      s.assignedAgentId = null;
      s.assignedAgentName = null;
      s.updatedAt = new Date().toISOString();
    }
    await saveLocal();
    return clone(s);
  },

  async markChatAdminNotified(sessionId) {
    const nowIso = new Date().toISOString();
    if (mode === 'mongodb') {
      await ChatSessionModel.updateOne({ sessionId }, { $set: { adminNotifiedAt: new Date(nowIso) } });
      return;
    }
    const s = localDb.chatSessions.find((x) => x.sessionId === sessionId);
    if (s) {
      s.adminNotifiedAt = nowIso;
      await saveLocal();
    }
  },

  async listWaitingChats() {
    if (mode === 'mongodb') {
      return ChatSessionModel.find({ status: 'waiting' }, { messages: 0 }).sort({ createdAt: 1 }).lean();
    }
    return localDb.chatSessions
      .filter((s) => s.status === 'waiting')
      .map(({ messages, ...rest }) => clone(rest));
  },

  // Atomic check prevents duplicate accept race conditions
  async acceptChat(sessionId, { role, staffKey, agentId = null, agentName }) {
    if (mode === 'mongodb') {
      return ChatSessionModel.findOneAndUpdate(
        { sessionId, status: 'waiting' },
        {
          $set: {
            status: 'active',
            assignedByRole: role,
            assignedStaffKey: staffKey,
            assignedAgentId: agentId,
            assignedAgentName: agentName,
            updatedAt: new Date()
          }
        },
        { new: true }
      ).lean();
    }
    const s = localDb.chatSessions.find((x) => x.sessionId === sessionId && x.status === 'waiting');
    if (!s) return null;
    s.status = 'active';
    s.assignedByRole = role;
    s.assignedStaffKey = staffKey;
    s.assignedAgentId = agentId;
    s.assignedAgentName = agentName;
    s.updatedAt = new Date().toISOString();
    await saveLocal();
    return clone(s);
  },

  async appendChatMessage(sessionId, { messageId, sender, senderName = '', text }) {
    const msg = {
      messageId: messageId || crypto.randomUUID(),
      sender,
      senderName,
      text,
      createdAt: new Date().toISOString()
    };
    if (mode === 'mongodb') {
      await ChatSessionModel.findOneAndUpdate(
        { sessionId },
        { $push: { messages: msg }, $set: { updatedAt: new Date() } },
        { upsert: true }
      );
      return msg;
    }
    let s = localDb.chatSessions.find((x) => x.sessionId === sessionId);
    if (!s) {
      s = {
        _id: newId(),
        sessionId,
        language: 'en',
        status: 'active',
        messages: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      localDb.chatSessions.push(s);
    }
    s.messages.push(msg);
    s.updatedAt = new Date().toISOString();
    await saveLocal();
    return msg;
  },

  async closeChat(sessionId) {
    if (mode === 'mongodb') {
      return ChatSessionModel.findOneAndUpdate(
        { sessionId },
        { $set: { status: 'closed', updatedAt: new Date() } },
        { new: true }
      ).lean();
    }
    const s = localDb.chatSessions.find((x) => x.sessionId === sessionId);
    if (s) {
      s.status = 'closed';
      s.updatedAt = new Date().toISOString();
      await saveLocal();
      return clone(s);
    }
    return null;
  },

  async getChatMessages(sessionId) {
    if (mode === 'mongodb') {
      const s = await ChatSessionModel.findOne({ sessionId }).lean();
      return s ? s.messages || [] : [];
    }
    const s = localDb.chatSessions.find((x) => x.sessionId === sessionId);
    return s ? clone(s.messages || []) : [];
  },

  // ---------------- ANALYTICS (AGGREGATED & PRIVACY-SAFE) ----------------
  async logVisit(data) {
    if (mode === 'mongodb') {
      await VisitModel.create(data);
      return;
    }
    localDb.visits.unshift({ _id: newId(), ...data, createdAt: new Date().toISOString() });
    if (localDb.visits.length > 2000) localDb.visits = localDb.visits.slice(0, 2000);
    await saveLocal();
  },

  async getAnalyticsAggregates(days = 14) {
    const safeDays = Math.min(90, Math.max(1, Number(days) || 14));
    const cutoff = new Date(Date.now() - safeDays * 86400 * 1000);

    let rows = [];
    if (mode === 'mongodb') {
      rows = await VisitModel.find({ createdAt: { $gte: cutoff } }).sort({ createdAt: -1 }).lean();
    } else {
      rows = localDb.visits.filter((v) => new Date(v.createdAt) >= cutoff);
    }

    const dailyMap = new Map();
    for (let i = safeDays - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86400 * 1000).toISOString().slice(0, 10);
      dailyMap.set(d, 0);
    }
    const pageMap = new Map();
    const regionMap = new Map();
    const uniqueVisitors = new Set();

    for (const v of rows) {
      const day = new Date(v.createdAt).toISOString().slice(0, 10);
      if (dailyMap.has(day)) dailyMap.set(day, dailyMap.get(day) + 1);
      const p = v.path || '/';
      pageMap.set(p, (pageMap.get(p) || 0) + 1);
      const geo = [v.city, v.region].filter(Boolean).join(', ') || 'Unresolved (privacy preserved)';
      regionMap.set(geo, (regionMap.get(geo) || 0) + 1);
      if (v.visitorHash) uniqueVisitors.add(v.visitorHash);
    }

    return {
      totalVisits: rows.length,
      uniqueVisitors: uniqueVisitors.size,
      dailyTrend: Array.from(dailyMap.entries()).map(([date, count]) => ({ date, count })),
      topPages: Array.from(pageMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([pathName, count]) => ({ path: pathName, count })),
      geographicSummary: Array.from(regionMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([location, count]) => ({ location, count })),
      recent: rows.slice(0, 30).map((v) => ({
        city: v.city || null,
        region: v.region || null,
        path: v.path || '/',
        visitorToken: v.visitorHash ? `anon-${v.visitorHash.slice(0, 6)}` : 'anon',
        createdAt: v.createdAt
      }))
    };
  },

  async logPreciseLocation(data, retentionDays = env.LOCATION_RETENTION_DAYS) {
    const expiresAt = new Date(Date.now() + retentionDays * 86400 * 1000).toISOString();
    const doc = { ...data, consentConfirmed: true, expiresAt };
    if (mode === 'mongodb') {
      await PreciseLocationModel.create(doc);
      return;
    }
    localDb.preciseLocations.unshift({ _id: newId(), ...doc, createdAt: new Date().toISOString() });
    if (localDb.preciseLocations.length > 200) localDb.preciseLocations = localDb.preciseLocations.slice(0, 200);
    await saveLocal();
  },

  async listPreciseLocations() {
    const now = Date.now();
    if (mode === 'mongodb') {
      return PreciseLocationModel.find({ expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).limit(100).lean();
    }
    localDb.preciseLocations = localDb.preciseLocations.filter((l) => !l.expiresAt || new Date(l.expiresAt).getTime() > now);
    return clone(localDb.preciseLocations.slice(0, 100));
  },

  async purgeExpiredLocations() {
    if (mode === 'mongodb') {
      const res = await PreciseLocationModel.deleteMany({ expiresAt: { $lte: new Date() } });
      return res.deletedCount || 0;
    }
    const before = localDb.preciseLocations.length;
    const now = Date.now();
    localDb.preciseLocations = localDb.preciseLocations.filter((l) => !l.expiresAt || new Date(l.expiresAt).getTime() > now);
    await saveLocal();
    return before - localDb.preciseLocations.length;
  },

  async purgeAllLocations() {
    if (mode === 'mongodb') {
      const res = await PreciseLocationModel.deleteMany({});
      return res.deletedCount || 0;
    }
    const count = localDb.preciseLocations.length;
    localDb.preciseLocations = [];
    await saveLocal();
    return count;
  },

  // ---------------- EMAIL RETRY QUEUE ----------------
  async enqueueEmailRetry({
    dedupeKey,
    kind,
    toEmail,
    toName = '',
    subject,
    htmlContent,
    textContent,
    reason = '',
    nextAttemptAt
  }) {
    const now = new Date().toISOString();
    const nextIso = nextAttemptAt ? new Date(nextAttemptAt).toISOString() : new Date(Date.now() + 120 * 1000).toISOString();
    if (mode === 'mongodb') {
      const doc = await EmailQueueModel.findOneAndUpdate(
        { dedupeKey },
        {
          $setOnInsert: {
            dedupeKey,
            kind,
            toEmail,
            toName,
            subject,
            htmlContent,
            textContent,
            status: 'pending',
            attempts: 0,
            createdAt: new Date(now)
          },
          $set: {
            lastReason: String(reason || ''),
            nextAttemptAt: new Date(nextIso),
            updatedAt: new Date(now)
          }
        },
        { upsert: true, new: true }
      ).lean();
      return { ...doc, _id: String(doc._id) };
    }

    const existing = localDb.emailQueue.find((q) => q.dedupeKey === dedupeKey);
    if (existing) {
      if (existing.status === 'pending') {
        existing.lastReason = String(reason || '');
        existing.nextAttemptAt = nextIso;
        existing.updatedAt = now;
        await saveLocal();
      }
      return clone(existing);
    }

    const item = {
      _id: newId(),
      dedupeKey,
      kind,
      toEmail,
      toName,
      subject,
      htmlContent,
      textContent,
      status: 'pending',
      attempts: 0,
      lastReason: String(reason || ''),
      nextAttemptAt: nextIso,
      sentAt: null,
      createdAt: now,
      updatedAt: now
    };
    localDb.emailQueue.push(item);
    if (localDb.emailQueue.length > 500) localDb.emailQueue = localDb.emailQueue.slice(-500);
    await saveLocal();
    return clone(item);
  },

  async listDueEmailQueue(limit = 10) {
    const now = new Date();
    if (mode === 'mongodb') {
      const list = await EmailQueueModel.find({ status: 'pending', nextAttemptAt: { $lte: now } })
        .sort({ nextAttemptAt: 1 })
        .limit(limit)
        .lean();
      return list.map((x) => ({ ...x, _id: String(x._id) }));
    }
    const nowMs = now.getTime();
    return clone(
      localDb.emailQueue
        .filter((x) => x.status === 'pending' && new Date(x.nextAttemptAt).getTime() <= nowMs)
        .sort((a, b) => new Date(a.nextAttemptAt) - new Date(b.nextAttemptAt))
        .slice(0, limit)
    );
  },

  async markEmailQueueSent(id) {
    const now = new Date().toISOString();
    if (mode === 'mongodb') {
      await EmailQueueModel.updateOne({ _id: id }, { $set: { status: 'sent', sentAt: new Date(now), updatedAt: new Date(now) } });
      return;
    }
    const item = localDb.emailQueue.find((x) => x._id === id);
    if (item) {
      item.status = 'sent';
      item.sentAt = now;
      item.updatedAt = now;
      await saveLocal();
    }
  },

  async rescheduleEmailQueue(id, { attempts, reason, nextAttemptAt, failed = false }) {
    const now = new Date().toISOString();
    const nextIso = nextAttemptAt ? new Date(nextAttemptAt).toISOString() : new Date(Date.now() + 300 * 1000).toISOString();
    const status = failed ? 'failed' : 'pending';
    if (mode === 'mongodb') {
      await EmailQueueModel.updateOne(
        { _id: id },
        { $set: { status, attempts, lastReason: String(reason || ''), nextAttemptAt: new Date(nextIso), updatedAt: new Date(now) } }
      );
      return;
    }
    const item = localDb.emailQueue.find((x) => x._id === id);
    if (item) {
      item.status = status;
      item.attempts = attempts;
      item.lastReason = String(reason || '');
      item.nextAttemptAt = nextIso;
      item.updatedAt = now;
      await saveLocal();
    }
  },

  async getEmailQueueStats() {
    if (mode === 'mongodb') {
      const [pending, failed] = await Promise.all([
        EmailQueueModel.countDocuments({ status: 'pending' }),
        EmailQueueModel.countDocuments({ status: 'failed' })
      ]);
      return { pending, failed };
    }
    return {
      pending: localDb.emailQueue.filter((x) => x.status === 'pending').length,
      failed: localDb.emailQueue.filter((x) => x.status === 'failed').length
    };
  },

  async listEmailQueueForTests() {
    if (mode === 'mongodb') {
      return EmailQueueModel.find().lean();
    }
    return clone(localDb.emailQueue);
  }
};
