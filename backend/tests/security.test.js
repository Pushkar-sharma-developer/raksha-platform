import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

// Configure isolated test environment BEFORE importing app modules
const tempDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'raksha-test-'));
process.env.NODE_ENV = 'test';
process.env.ADMIN_USERNAME = 'admin_test';
process.env.ADMIN_PASSWORD = 'StrongTestAdminPassword!2026';
process.env.JWT_SECRET = 'test-jwt-secret-key-must-be-at-least-32-chars';
process.env.CSRF_SECRET = 'test-csrf-secret-key-must-be-at-least-32-chars';
process.env.MONGODB_URI = '';
process.env.LOGIN_RATE_LIMIT_MAX = '15';

const SAMPLE_PROOF =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

function buildValidComplaint(overrides = {}) {
  return {
    anonymous: true,
    contactType: 'whatsapp',
    contact: '+91 9876543210',
    incidentType: 'Online harassment',
    platformCategory: 'Instagram',
    assistanceMode: 'agent_assisted',
    authorizationAccepted: true,
    description: 'Valid complaint test description with sufficient detail.',
    consentAccepted: true,
    proofScreenshots: [{ dataUrl: SAMPLE_PROOF, label: 'Chat proof' }],
    ...overrides,
    suspectInfo: {
      identifier: '@suspect_handle',
      realNameUnknown: true,
      ...(overrides.suspectInfo || {})
    }
  };
}

const { configureDataDir, initDatabase, store } = await import('../src/db/store.js');
const { env } = await import('../src/config/env.js');
const { resetFreeTierForTests } = await import('../src/services/freeTierGuard.js');
const { processPendingEmailQueue, setEmailSenderForTests } = await import('../src/services/email.js');
configureDataDir(tempDataDir);
await initDatabase({ skipConnect: true });

const { createRakshaServer } = await import('../src/index.js');
const { server, io: ioServer } = createRakshaServer();

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const BASE = `http://127.0.0.1:${port}`;

const require = createRequire(path.resolve(process.cwd(), '../frontend/package.json'));
const { io } = require('socket.io-client');

class CookieJar {
  constructor() {
    this.map = new Map();
  }
  updateFromHeaders(headers) {
    const rawCookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
    for (const line of rawCookies) {
      const [pair] = line.split(';');
      const idx = pair.indexOf('=');
      if (idx <= 0) continue;
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      if (!v) this.map.delete(k);
      else this.map.set(k, v);
    }
  }
  toHeader() {
    return Array.from(this.map.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }
  getCsrf() {
    const raw = this.map.get('raksha_csrf') || '';
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
}

async function api(jar, p, { method = 'GET', body, skipCsrf = false, ip = '127.0.0.1' } = {}) {
  const headers = { 'X-Forwarded-For': ip };
  const cookieHeader = jar.toHeader();
  if (cookieHeader) headers.Cookie = cookieHeader;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase()) && !skipCsrf) {
    if (!jar.getCsrf()) {
      const csrfRes = await fetch(`${BASE}/api/csrf`, { headers: { Cookie: jar.toHeader() } });
      jar.updateFromHeaders(csrfRes.headers);
    }
    headers['X-CSRF-Token'] = jar.getCsrf();
    headers.Cookie = jar.toHeader();
  }

  const res = await fetch(`${BASE}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  jar.updateFromHeaders(res.headers);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

test.after(async () => {
  await new Promise((resolve) => ioServer.close(() => resolve()));
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(tempDataDir, { recursive: true, force: true });
});

test('CSRF protection rejects mutating calls without token and accepts valid token', async () => {
  const jar = new CookieJar();
  const bad = await api(jar, '/api/complaints', {
    method: 'POST',
    skipCsrf: true,
    body: buildValidComplaint()
  });
  assert.equal(bad.status, 403);

  const ok = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ description: 'Valid CSRF complaint description text' })
  });
  assert.equal(ok.status, 201);
  assert.ok(ok.data.refId.startsWith('CC-'));
});

test('Complaint validation requires contact source, suspect identifier, real name or Unknown, and >=1 proof screenshot', async () => {
  const jar = new CookieJar();

  // Missing contact rejected
  const noContact = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ contact: '' })
  });
  assert.equal(noContact.status, 400);

  // Missing suspect identifier rejected
  const noSuspectId = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ suspectInfo: { identifier: '', realNameUnknown: true } })
  });
  assert.equal(noSuspectId.status, 400);

  // Missing suspect realName when realNameUnknown=false rejected
  const noRealName = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ suspectInfo: { identifier: '@suspect', realNameUnknown: false, realName: '' } })
  });
  assert.equal(noRealName.status, 400);

  // Missing proof screenshots rejected
  const noProof = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ proofScreenshots: [] })
  });
  assert.equal(noProof.status, 400);

  // Deleted/blocked suspect account with old screenshot + realNameUnknown succeeds
  const deletedAcc = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({
      platformCategory: 'WhatsApp',
      suspectInfo: {
        identifier: '+91 9000011111',
        realNameUnknown: true,
        accountDeletedOrBlocked: true
      }
    })
  });
  assert.equal(deletedAcc.status, 201);

  const tracked = await api(jar, '/api/complaints/track', {
    method: 'POST',
    body: { refId: deletedAcc.data.refId, pin: deletedAcc.data.trackingPin }
  });
  assert.equal(tracked.status, 200);
  assert.equal(tracked.data.suspectInfo.realName, "I don't know");
  assert.equal(tracked.data.suspectInfo.accountDeletedOrBlocked, true);
});

test('Admin auth uses HttpOnly cookie, enforces role separation, and revokes token on logout', async () => {
  const adminJar = new CookieJar();
  const login = await api(adminJar, '/api/admin/login', {
    method: 'POST',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.authenticated, true);
  assert.equal(login.data.token, undefined);

  const setCookieJoined = (login.headers.getSetCookie?.() || []).join('\n');
  assert.match(setCookieJoined, /raksha_admin_sid=.*HttpOnly/i);

  const savedCookieHeader = adminJar.toHeader();

  // Create one male agent and one female agent
  const a1 = await api(adminJar, '/api/agents', {
    method: 'POST',
    body: { name: 'Agent One', role: 'Support Agent', gender: 'male', username: 'agent.one', password: 'AgentOnePassword!1' }
  });
  assert.equal(a1.status, 201);

  const a2 = await api(adminJar, '/api/agents', {
    method: 'POST',
    body: { name: 'Agent Priya', role: 'Support Agent', gender: 'female', username: 'agent.priya', password: 'AgentTwoPassword!2' }
  });
  assert.equal(a2.status, 201);

  // Logout admin & confirm previous cookie is immediately revoked
  const out = await api(adminJar, '/api/admin/logout', { method: 'POST' });
  assert.equal(out.status, 200);

  const replayRes = await fetch(`${BASE}/api/admin/stats`, {
    headers: { Cookie: savedCookieHeader }
  });
  assert.equal(replayRes.status, 401);
});

test('Female agent preference assigns strictly to active female agent or leaves unassigned if unavailable', async () => {
  const adminJar = new CookieJar();
  await api(adminJar, '/api/admin/login', {
    method: 'POST',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });
  await api(adminJar, '/api/admin/settings', { method: 'PATCH', body: { autoAssignEnabled: true } });

  const userJar = new CookieJar();
  const femalePrefCase = await api(userJar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ preferFemaleAgent: true, description: 'Female survivor requesting female agent support.' })
  });
  assert.equal(femalePrefCase.status, 201);

  const adminCheck = await api(adminJar, `/api/complaints?search=${femalePrefCase.data.refId}`);
  const matched = adminCheck.data.complaints.find((c) => c.refId === femalePrefCase.data.refId);
  assert.ok(matched);
  assert.equal(matched.preferFemaleAgent, true);
  assert.equal(matched.assignedAgentId.name, 'Agent Priya');
  assert.equal(matched.assignedAgentId.gender, 'female');

  // Deactivate female agent -> next female-preference complaint stays unassigned instead of assigning male agent
  const agents = await api(adminJar, '/api/agents');
  const femaleAg = agents.data.find((a) => a.username === 'agent.priya');
  await api(adminJar, `/api/agents/${femaleAg._id}`, { method: 'PATCH', body: { active: false } });

  const noFemaleCase = await api(userJar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({ preferFemaleAgent: true, description: 'Second case requesting female agent while unavailable.' })
  });
  assert.equal(noFemaleCase.status, 201);
  const checkUnassigned = await api(adminJar, `/api/complaints?search=${noFemaleCase.data.refId}`);
  const matched2 = checkUnassigned.data.complaints.find((c) => c.refId === noFemaleCase.data.refId);
  assert.equal(matched2.assignedAgentId, null);

  // Restore female agent active status
  await api(adminJar, `/api/agents/${femaleAg._id}`, { method: 'PATCH', body: { active: true } });
});

test('Agent permissions cannot access Admin endpoints or other agents cases, and deactivation invalidates session', async () => {
  const adminJar = new CookieJar();
  await api(adminJar, '/api/admin/login', {
    method: 'POST',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });

  // Disable auto-assign temporarily via settings so we test explicit assignment
  await api(adminJar, '/api/admin/settings', { method: 'PATCH', body: { autoAssignEnabled: false } });

  // User creates a minor + urgent anonymous complaint
  const userJar = new CookieJar();
  const filed = await api(userJar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({
      anonymous: true,
      isMinor: true,
      urgency: 'Ongoing / Urgent',
      incidentType: 'Blackmail / sextortion',
      platformCategory: 'Other',
      platformOther: 'Telegram',
      description: 'Someone is threatening to share morphed images of a student.'
    })
  });
  assert.equal(filed.status, 201);
  assert.equal(filed.data.safeguards.requiresHumanReview, true);

  // Assign case specifically to Agent One
  const agents = await api(adminJar, '/api/agents');
  const ag1 = agents.data.find((a) => a.username === 'agent.one');
  const ag2 = agents.data.find((a) => a.username === 'agent.priya');
  assert.ok(ag1 && ag2);

  await api(adminJar, `/api/complaints/${filed.data.refId}/assign`, {
    method: 'PATCH',
    body: { agentId: ag1._id }
  });

  // Log in as Agent Two and confirm strict permission boundaries
  const ag2Jar = new CookieJar();
  const l2 = await api(ag2Jar, '/api/agents/login', {
    method: 'POST',
    body: { username: 'agent.priya', password: 'AgentTwoPassword!2' }
  });
  assert.equal(l2.status, 200);

  // Agent CANNOT hit Admin endpoints
  assert.equal((await api(ag2Jar, '/api/complaints')).status, 401);
  assert.equal((await api(ag2Jar, '/api/admin/stats')).status, 401);
  assert.equal((await api(ag2Jar, '/api/admin/audit-logs')).status, 401);
  assert.equal((await api(ag2Jar, '/api/analytics/locations?purpose=testing')).status, 401);
  assert.equal((await api(ag2Jar, `/api/complaints/${filed.data.refId}/assign`, { method: 'PATCH', body: { agentId: ag2._id } })).status, 401);

  // Agent Two CANNOT view/update Agent One's case
  assert.equal(
    (await api(ag2Jar, `/api/complaints/${filed.data.refId}/status`, { method: 'PATCH', body: { status: 'Resolved' } })).status,
    403
  );

  // Agent One CAN access, sees contact + proof, and CANNOT resolve under-18 case without human review note
  const ag1Jar = new CookieJar();
  await api(ag1Jar, '/api/agents/login', {
    method: 'POST',
    body: { username: 'agent.one', password: 'AgentOnePassword!1' }
  });
  const ag1Cases = await api(ag1Jar, '/api/complaints/assigned');
  const assignedCase = ag1Cases.data.find((c) => c.refId === filed.data.refId);
  assert.ok(assignedCase);
  assert.equal(assignedCase.contact, '+91 9876543210');
  assert.equal(assignedCase.proofScreenshots.length, 1);

  const resolveEarly = await api(ag1Jar, `/api/complaints/${filed.data.refId}/status`, {
    method: 'PATCH',
    body: { status: 'Resolved' }
  });
  assert.equal(resolveEarly.status, 400);

  // With human review note, status update succeeds
  const resolveWithNote = await api(ag1Jar, `/api/complaints/${filed.data.refId}/status`, {
    method: 'PATCH',
    body: { status: 'Under Investigation', note: 'Reviewed with survivor and shared StopNCII steps.' }
  });
  assert.equal(resolveWithNote.status, 200);

  // Admin deactivates Agent One -> Agent One session immediately becomes invalid
  await api(adminJar, `/api/agents/${ag1._id}`, { method: 'PATCH', body: { active: false } });
  const afterDeactivate = await api(ag1Jar, '/api/complaints/assigned');
  assert.equal(afterDeactivate.status, 401);

  // Reactivate Agent One for socket test
  await api(adminJar, `/api/agents/${ag1._id}`, { method: 'PATCH', body: { active: true } });
});

test('Anonymous complaint masks name & account email while sharing contact source, and Track requires Ref+PIN', async () => {
  const userJar = new CookieJar();
  const su = await api(userJar, '/api/auth/signup', {
    method: 'POST',
    body: { name: 'Real Victim Name', email: 'victim.private@example.com', password: 'SafePassword!23' }
  });
  assert.equal(su.status, 200);
  const ver = await api(userJar, '/api/auth/signup/verify', {
    method: 'POST',
    body: { email: 'victim.private@example.com', otp: su.data.devOtp }
  });
  assert.equal(ver.status, 200);

  const anonCase = await api(userJar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({
      anonymous: true,
      name: 'Should Be Stripped',
      contactType: 'instagram',
      contact: '@safe_contact_only',
      incidentType: 'Morphed or leaked images',
      description: 'Anonymous case filed while signed in to account.'
    })
  });
  assert.equal(anonCase.status, 201);

  const adminJar = new CookieJar();
  await api(adminJar, '/api/admin/login', {
    method: 'POST',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });

  const list = await api(adminJar, `/api/complaints?search=${anonCase.data.refId}`);
  const match = list.data.complaints.find((c) => c.refId === anonCase.data.refId);
  assert.ok(match);
  assert.equal(match.name, '');
  assert.equal(match.submittedByUserId, null);
  assert.equal(match.contactType, 'instagram');
  assert.equal(match.contact, '@safe_contact_only');

  // Wrong PIN fails
  assert.equal(
    (await api(new CookieJar(), '/api/complaints/track', { method: 'POST', body: { refId: anonCase.data.refId, pin: '000000' } })).status,
    404
  );
  // Correct PIN succeeds
  assert.equal(
    (await api(new CookieJar(), '/api/complaints/track', { method: 'POST', body: { refId: anonCase.data.refId, pin: anonCase.data.trackingPin } })).status,
    200
  );
});

test('Destructive purge endpoints enforce re-authentication, confirmation string, archive snapshot, and audit log', async () => {
  const adminJar = new CookieJar();
  await api(adminJar, '/api/admin/login', {
    method: 'POST',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });

  const badPw = await api(adminJar, '/api/complaints/purge-unreviewed', {
    method: 'DELETE',
    body: { password: 'WrongPassword', confirmationText: 'PURGE_UNREVIEWED', reason: 'Test audit reason' }
  });
  assert.equal(badPw.status, 403);

  const badConfirm = await api(adminJar, '/api/complaints/purge-unreviewed', {
    method: 'DELETE',
    body: { password: 'StrongTestAdminPassword!2026', confirmationText: 'WRONG', reason: 'Test audit reason' }
  });
  assert.equal(badConfirm.status, 400);

  const goodPurge = await api(adminJar, '/api/complaints/purge-unreviewed', {
    method: 'DELETE',
    body: { password: 'StrongTestAdminPassword!2026', confirmationText: 'PURGE_UNREVIEWED', reason: 'Automated safety test' }
  });
  assert.equal(goodPurge.status, 200);

  const archives = await api(adminJar, '/api/admin/archives');
  assert.ok(archives.data.some((a) => a.type === 'purge_unreviewed'));

  const logs = await api(adminJar, '/api/admin/audit-logs?action=PURGE_UNREVIEWED');
  assert.ok(logs.data.logs.length >= 1);
});

test('Location records require consent on intake and justified purpose on admin retrieval', async () => {
  const anonJar = new CookieJar();
  const missingConsent = await api(anonJar, '/api/analytics/location', {
    method: 'POST',
    body: { latitude: 28.6139, longitude: 77.209 }
  });
  assert.equal(missingConsent.status, 400);

  const okConsent = await api(anonJar, '/api/analytics/location', {
    method: 'POST',
    body: { consentConfirmed: true, latitude: 28.6139, longitude: 77.209, purpose: 'Language reach' }
  });
  assert.equal(okConsent.status, 200);

  const adminJar = new CookieJar();
  await api(adminJar, '/api/admin/login', {
    method: 'POST',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });

  assert.equal((await api(adminJar, '/api/analytics/locations')).status, 400);

  const locs = await api(adminJar, '/api/analytics/locations?purpose=Outreach%20Planning');
  assert.equal(locs.status, 200);
  assert.ok(locs.data.length >= 1);

  const audit = await api(adminJar, '/api/admin/audit-logs?action=LOCATION_RECORDS_ACCESSED');
  assert.ok(audit.data.logs.length >= 1);
});

test('Socket.IO enforces cookie authentication, anti-hijacking, atomic accept, and ownership', async () => {
  await assert.rejects(
    new Promise((resolve, reject) => {
      const s = io(BASE, { auth: { channel: 'visitor' }, transports: ['websocket'], reconnection: false });
      s.on('connect', () => {
        s.disconnect();
        resolve();
      });
      s.on('connect_error', (err) => {
        s.disconnect();
        reject(err);
      });
    })
  );

  await assert.rejects(
    new Promise((resolve, reject) => {
      const s = io(BASE, { auth: { channel: 'admin' }, transports: ['websocket'], reconnection: false });
      s.on('connect', () => {
        s.disconnect();
        resolve();
      });
      s.on('connect_error', (err) => {
        s.disconnect();
        reject(err);
      });
    })
  );

  const visitorJar = new CookieJar();
  const chatSess = await api(visitorJar, '/api/chat/session', { method: 'POST' });
  const sid = chatSess.data.sessionId;

  const a1Jar = new CookieJar();
  const a1Login = await api(a1Jar, '/api/agents/login', {
    method: 'POST',
    body: { username: 'agent.one', password: 'AgentOnePassword!1' }
  });
  assert.equal(a1Login.status, 200);

  const a2Jar = new CookieJar();
  const a2Login = await api(a2Jar, '/api/agents/login', {
    method: 'POST',
    body: { username: 'agent.priya', password: 'AgentTwoPassword!2' }
  });
  assert.equal(a2Login.status, 200);

  const visitorSock = io(BASE, {
    auth: { channel: 'visitor' },
    extraHeaders: { Cookie: visitorJar.toHeader() },
    transports: ['websocket'],
    reconnection: false
  });
  const a1Sock = io(BASE, {
    auth: { channel: 'agent' },
    extraHeaders: { Cookie: a1Jar.toHeader() },
    transports: ['websocket'],
    reconnection: false
  });
  const a2Sock = io(BASE, {
    auth: { channel: 'agent' },
    extraHeaders: { Cookie: a2Jar.toHeader() },
    transports: ['websocket'],
    reconnection: false
  });

  function waitConnect(sock) {
    return new Promise((resolve, reject) => {
      sock.once('connect', resolve);
      sock.once('connect_error', reject);
    });
  }

  await Promise.all([waitConnect(visitorSock), waitConnect(a1Sock), waitConnect(a2Sock)]);

  const startAck = await new Promise((r) => visitorSock.emit('chat:start', { language: 'hi' }, r));
  assert.equal(startAck.ok, true);
  assert.equal(startAck.sessionId, sid);

  const accept1 = await new Promise((r) => a1Sock.emit('chat:accept', { sessionId: sid }, r));
  assert.equal(accept1.ok, true);

  const accept2 = await new Promise((r) => a2Sock.emit('chat:accept', { sessionId: sid }, r));
  assert.equal(accept2.ok, false);

  const hijack = await new Promise((r) => a2Sock.emit('chat:message', { sessionId: sid, text: 'Hijack attempt' }, r));
  assert.equal(hijack.ok, false);

  const msgAck = await new Promise((r) => visitorSock.emit('chat:message', { sessionId: 'spoofed', text: 'Need help', sender: 'admin' }, r));
  assert.equal(msgAck.ok, true);
  assert.equal(msgAck.message.sender, 'user');

  visitorSock.disconnect();
  a1Sock.disconnect();
  a2Sock.disconnect();
});

test('Zero paid services: SMS OTP disabled, phone defaults to Unverified, Email/Instagram verify works, and free limit hard-stops', async () => {
  const jar = new CookieJar();
  const health = await api(jar, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.paidServicesEnabled, false);
  assert.equal(health.data.smsOtpEnabled, false);
  assert.equal(health.data.freeTierStatus.cardRequired, false);

  // 1. Phone number without Email/Instagram verification is ALWAYS saved as Unverified (client spoofing ignored)
  const phoneOnly = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({
      contactType: 'phone',
      contact: '+91 9811122233',
      contactVerificationStatus: 'verified',
      platformCategory: 'Facebook',
      suspectInfo: { identifier: 'suspect.fb.profile', realNameUnknown: true, profileConfirmed: 'yes' }
    })
  });
  assert.equal(phoneOnly.status, 201);
  assert.equal(phoneOnly.data.contactVerificationStatus, 'unverified');
  assert.equal(phoneOnly.data.contactVerifiedBy, 'none');

  const trackedPhone = await api(jar, '/api/complaints/track', {
    method: 'POST',
    body: { refId: phoneOnly.data.refId, pin: phoneOnly.data.trackingPin }
  });
  assert.equal(trackedPhone.status, 200);
  assert.equal(trackedPhone.data.contactVerificationStatus, 'unverified');
  assert.equal(trackedPhone.data.platformCategory, 'Facebook');
  assert.equal(trackedPhone.data.suspectInfo.profileConfirmed, 'yes');

  // 2. Verify via free Email OTP with daily limit hard-stop
  resetFreeTierForTests({ email: 1 });
  const emailStart = await api(jar, '/api/complaints/verify-contact/email/start', {
    method: 'POST',
    body: { email: 'survivor.verify@example.com' }
  });
  assert.equal(emailStart.status, 200);
  assert.ok(emailStart.data.challengeToken && emailStart.data.devOtp);

  // Exceeding free email quota stops cleanly (429) instead of charging
  const overQuota = await api(jar, '/api/complaints/verify-contact/email/start', {
    method: 'POST',
    body: { email: 'another@example.com' }
  });
  assert.equal(overQuota.status, 429);
  assert.equal(overQuota.data.freeTierLimitReached, true);
  resetFreeTierForTests({ email: 250 });

  const emailConfirm = await api(jar, '/api/complaints/verify-contact/email/confirm', {
    method: 'POST',
    body: {
      email: 'survivor.verify@example.com',
      otp: emailStart.data.devOtp,
      challengeToken: emailStart.data.challengeToken
    }
  });
  assert.equal(emailConfirm.status, 200);
  assert.equal(emailConfirm.data.verified, true);

  const phoneWithEmail = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({
      contactType: 'phone',
      contact: '+91 9811122244',
      contactVerificationToken: emailConfirm.data.verificationToken
    })
  });
  assert.equal(phoneWithEmail.status, 201);
  assert.equal(phoneWithEmail.data.contactVerificationStatus, 'verified');
  assert.equal(phoneWithEmail.data.contactVerifiedBy, 'email');

  // 3. Verify via free Instagram handle
  const igConfirm = await api(jar, '/api/complaints/verify-contact/instagram/confirm', {
    method: 'POST',
    body: { instagramHandle: '@safe_reporter_22' }
  });
  assert.equal(igConfirm.status, 200);
  assert.equal(igConfirm.data.verified, true);

  const phoneWithIg = await api(jar, '/api/complaints', {
    method: 'POST',
    body: buildValidComplaint({
      contactType: 'whatsapp',
      contact: '+91 9811122255',
      contactVerificationToken: igConfirm.data.verificationToken
    })
  });
  assert.equal(phoneWithIg.status, 201);
  assert.equal(phoneWithIg.data.contactVerificationStatus, 'verified');
  assert.equal(phoneWithIg.data.contactVerifiedBy, 'instagram');
});

test('Login rate limiter blocks excessive brute-force login attempts with 429', async () => {
  const jar = new CookieJar();
  let lastStatus = 200;
  for (let i = 0; i < 18; i += 1) {
    const res = await api(jar, '/api/admin/login', {
      method: 'POST',
      ip: '10.99.99.99',
      body: { username: 'admin_test', password: 'WrongPassword' }
    });
    lastStatus = res.status;
    if (lastStatus === 429) break;
  }
  assert.equal(lastStatus, 429);
});

test('Complaint Acknowledgement Receipt masks hidden identity, defaults empty fields, never leaks PIN/notes, and enforces access control', async () => {
  const adminJar = new CookieJar();
  const aLogin = await api(adminJar, '/api/admin/login', {
    method: 'POST',
    ip: '10.77.77.1',
    body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
  });
  assert.equal(aLogin.status, 200);
  await api(adminJar, '/api/admin/settings', { method: 'PATCH', ip: '10.77.77.1', body: { autoAssignEnabled: false } });

  const victimJar = new CookieJar();
  // Anonymous filing with optional empty fields
  const anonCreate = await api(victimJar, '/api/complaints', {
    method: 'POST',
    ip: '10.77.77.2',
    body: buildValidComplaint({
      anonymous: true,
      name: 'Should Stay Hidden',
      victimCityState: 'Patna, Bihar',
      contactType: 'phone',
      contact: '+91 9811100022',
      suspectInfo: {
        identifier: '@unknown_blackmailer',
        realNameUnknown: true
      },
      proofScreenshots: [
        {
          label: 'chat_threat_proof.png',
          dataUrl: SAMPLE_PROOF
        }
      ]
    })
  });
  assert.equal(anonCreate.status, 201);
  const anonRef = anonCreate.data.refId;
  const anonPin = anonCreate.data.trackingPin;
  const r = anonCreate.data.receipt;

  assert.ok(r);
  assert.equal(r.refId, anonRef);
  assert.match(r.submittedAtIst, /IST$/);
  assert.equal(r.victim.name, 'Hidden');
  assert.equal(r.victim.contact, 'Hidden');
  assert.equal(r.victim.cityState, 'Hidden');
  assert.equal(r.suspect.name, 'Not provided');
  assert.equal(r.suspect.profileLink, 'Not provided');
  assert.equal(r.incident.date, 'Not provided');
  assert.deepEqual(r.incident.proofFileNames, ['chat_threat_proof.png']);
  assert.equal(r.disclaimer, 'This is not an FIR or a government/police document.');
  const serializedReceipt = JSON.stringify(r);
  assert.equal(serializedReceipt.includes(anonPin), false);
  assert.equal(serializedReceipt.includes('Should Stay Hidden'), false);
  assert.equal('notes' in r, false);
  assert.equal('trackingPin' in r, false);

  // Victim who just filed can open via HttpOnly receipt cookie
  const victimReceipt = await api(victimJar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.2' });
  assert.equal(victimReceipt.status, 200);
  assert.equal(victimReceipt.data.refId, anonRef);

  // Unauthenticated stranger is blocked (401)
  const strangerJar = new CookieJar();
  const strangerRes = await api(strangerJar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.3' });
  assert.equal(strangerRes.status, 401);

  // Another logged-in user cannot open someone else's receipt (403)
  const otherUserJar = new CookieJar();
  const s = await api(otherUserJar, '/api/auth/signup', {
    method: 'POST',
    ip: '10.77.77.4',
    body: { name: 'Other User', email: 'other.receipt@example.com', password: 'OtherPass!123' }
  });
  await api(otherUserJar, '/api/auth/signup/verify', {
    method: 'POST',
    ip: '10.77.77.4',
    body: { email: 'other.receipt@example.com', otp: s.data.devOtp }
  });
  const otherTry = await api(otherUserJar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.4' });
  assert.equal(otherTry.status, 403);

  // Stranger who tracks with Ref ID + PIN unlocks the receipt
  const trackRes = await api(strangerJar, '/api/complaints/track', {
    method: 'POST',
    ip: '10.77.77.3',
    body: { refId: anonRef, pin: anonPin }
  });
  assert.equal(trackRes.status, 200);
  assert.equal(trackRes.data.receipt.refId, anonRef);
  const afterTrackReceipt = await api(strangerJar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.3' });
  assert.equal(afterTrackReceipt.status, 200);

  // Authorized Admin & Assigned Agent access vs Unassigned Agent blocked (403)
  const agents = await api(adminJar, '/api/agents', { ip: '10.77.77.1' });
  const ag1 = agents.data.find((a) => a.username === 'agent.one');
  await api(adminJar, `/api/complaints/${anonRef}/assign`, { method: 'PATCH', ip: '10.77.77.1', body: { agentId: ag1._id } });

  const adminReceipt = await api(adminJar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.1' });
  assert.equal(adminReceipt.status, 200);
  assert.equal(adminReceipt.data.assignedAgent.name, 'Agent One');

  const ag1Jar = new CookieJar();
  await api(ag1Jar, '/api/agents/login', { method: 'POST', ip: '10.77.77.5', body: { username: 'agent.one', password: 'AgentOnePassword!1' } });
  const ag1Receipt = await api(ag1Jar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.5' });
  assert.equal(ag1Receipt.status, 200);

  const ag2Jar = new CookieJar();
  await api(ag2Jar, '/api/agents/login', { method: 'POST', ip: '10.77.77.6', body: { username: 'agent.priya', password: 'AgentTwoPassword!2' } });
  const ag2Receipt = await api(ag2Jar, `/api/complaints/${anonRef}/receipt`, { ip: '10.77.77.6' });
  assert.equal(ag2Receipt.status, 403);

  // Named complaint preserves explicit fields & shows Not provided when blank
  const namedCreate = await api(otherUserJar, '/api/complaints', {
    method: 'POST',
    ip: '10.77.77.4',
    body: buildValidComplaint({
      anonymous: false,
      name: 'Riya Sharma',
      victimCityState: 'Jaipur, Rajasthan',
      contactType: 'whatsapp',
      contact: '+91 9811100099',
      incidentDate: '2026-12-20',
      suspectInfo: {
        identifier: '@dummy_suspect',
        realName: 'Vikram Rao',
        realNameUnknown: false,
        profileUrl: 'https://instagram.com/dummy_suspect'
      }
    })
  });
  assert.equal(namedCreate.status, 201);
  assert.equal(namedCreate.data.receipt.victim.name, 'Riya Sharma');
  assert.equal(namedCreate.data.receipt.victim.cityState, 'Jaipur, Rajasthan');
  assert.equal(namedCreate.data.receipt.victim.contact, 'WHATSAPP: +91 9811100099');
  assert.equal(namedCreate.data.receipt.suspect.name, 'Vikram Rao');
  assert.equal(namedCreate.data.receipt.suspect.profileLink, 'https://instagram.com/dummy_suspect');
  assert.equal(namedCreate.data.receipt.incident.date, '2026-12-20');
});

test('Email notifications: verified-only receipts, neutral deduplicated status updates, redacted admin alerts, throttling, and retry queue', async () => {
  const sentEmails = [];
  let shouldFailSend = false;
  const prevNotifyEmail = env.ADMIN_NOTIFY_EMAIL;

  resetFreeTierForTests({ email: 50 });
  env.ADMIN_NOTIFY_EMAIL = 'admin.ops.notify@example.com';
  setEmailSenderForTests(async (mail) => {
    if (shouldFailSend) return { delivered: false, reason: 'brevo_status_503' };
    sentEmails.push(mail);
    return { delivered: true };
  });

  try {
    // 1. Admin login for later status changes
    const adminJar = new CookieJar();
    const admLogin = await api(adminJar, '/api/admin/login', {
      method: 'POST',
      ip: '10.88.1.1',
      body: { username: 'admin_test', password: 'StrongTestAdminPassword!2026' }
    });
    assert.equal(admLogin.status, 200);

    // 2. Logged-in verified victim files anonymous complaint -> receipt emailed to logged-in verified Gmail + admin alert sent (NO PII!)
    const userJar = new CookieJar();
    const signupRes = await api(userJar, '/api/auth/signup', {
      method: 'POST',
      ip: '10.88.1.2',
      body: { name: 'Asha Private', email: 'asha.verified@example.com', password: 'SafeUserPass!123' }
    });
    assert.equal(signupRes.status, 200);
    const otpMail = sentEmails.find((m) => m.toEmail === 'asha.verified@example.com' && /Verify/.test(m.subject));
    assert.ok(otpMail);
    const signupOtp = otpMail.subject.match(/(\d{4})/)?.[1];
    assert.ok(signupOtp);

    const verRes = await api(userJar, '/api/auth/signup/verify', {
      method: 'POST',
      ip: '10.88.1.2',
      body: { email: 'asha.verified@example.com', otp: signupOtp }
    });
    assert.equal(verRes.status, 200);

    const filedAnon = await api(userJar, '/api/complaints', {
      method: 'POST',
      ip: '10.88.1.2',
      body: buildValidComplaint({
        anonymous: true,
        contactType: 'phone',
        contact: '+91 9811199900',
        description: 'PRIVATE_DESC_SHOULD_NEVER_BE_IN_STATUS_OR_ADMIN_EMAILS',
        suspectInfo: {
          identifier: '@bad_suspect_id_99',
          realName: 'Suspect Real Name Secret',
          realNameUnknown: false
        },
        proofScreenshots: [{ label: 'secret_proof_file.png', dataUrl: SAMPLE_PROOF }]
      })
    });
    assert.equal(filedAnon.status, 201);
    assert.equal(filedAnon.data.hasVerifiedEmail, true);
    assert.equal(filedAnon.data.receiptEmailDelivered, true);

    const receiptMail = sentEmails.find((m) => m.toEmail === 'asha.verified@example.com' && m.subject === 'Confirmation of your request');
    assert.ok(receiptMail);
    assert.equal(receiptMail.textContent.includes(filedAnon.data.trackingPin), false);
    assert.equal(receiptMail.textContent.includes('Hidden'), true);

    const adminComplaintMail = sentEmails.find(
      (m) => m.toEmail === 'admin.ops.notify@example.com' && m.subject.includes(filedAnon.data.refId)
    );
    assert.ok(adminComplaintMail);
    assert.equal(adminComplaintMail.textContent.includes('New Complaint'), true);
    assert.equal(adminComplaintMail.textContent.includes('/admin'), true);
    assert.equal(adminComplaintMail.textContent.includes('9811199900'), false);
    assert.equal(adminComplaintMail.textContent.includes('PRIVATE_DESC_SHOULD_NEVER'), false);
    assert.equal(adminComplaintMail.textContent.includes('@bad_suspect_id_99'), false);
    assert.equal(adminComplaintMail.textContent.includes('secret_proof_file.png'), false);

    // 3. Unverified phone complaint (no login, no verified email) -> NO victim receipt email sent, complaint still saved + admin alert sent
    const beforeCount = sentEmails.length;
    const unverifiedFiled = await api(new CookieJar(), '/api/complaints', {
      method: 'POST',
      ip: '10.88.1.3',
      body: buildValidComplaint({
        anonymous: false,
        name: 'No Email Victim',
        contactType: 'phone',
        contact: '+91 9822200011'
      })
    });
    assert.equal(unverifiedFiled.status, 201);
    assert.equal(unverifiedFiled.data.hasVerifiedEmail, false);
    assert.equal(unverifiedFiled.data.receiptEmailDelivered, false);
    const victimMailsForUnverified = sentEmails.slice(beforeCount).filter((m) => m.toEmail !== 'admin.ops.notify@example.com');
    assert.equal(victimMailsForUnverified.length, 0);

    // 4. Status change sends neutral status email WITHOUT description/suspect/notes; repeated identical status sends NO duplicate
    const internalNote = 'INTERNAL_AGENT_NOTE_SHOULD_NEVER_LEAK';
    const statusChange1 = await api(adminJar, `/api/complaints/${filedAnon.data.refId}/status`, {
      method: 'PATCH',
      ip: '10.88.1.1',
      body: { status: 'Under Investigation', note: internalNote }
    });
    assert.equal(statusChange1.status, 200);

    const statusMails1 = sentEmails.filter((m) => m.toEmail === 'asha.verified@example.com' && m.subject === 'Update on your request');
    assert.equal(statusMails1.length, 1);
    assert.equal(statusMails1[0].textContent.includes(filedAnon.data.refId), true);
    assert.equal(statusMails1[0].textContent.includes('Under Investigation'), true);
    assert.equal(statusMails1[0].textContent.includes('IST'), true);
    assert.equal(statusMails1[0].textContent.includes('PRIVATE_DESC_SHOULD_NEVER'), false);
    assert.equal(statusMails1[0].textContent.includes(internalNote), false);
    assert.equal(statusMails1[0].textContent.includes('@bad_suspect_id_99'), false);

    // Duplicate same status update must NOT send duplicate email
    const statusSame = await api(adminJar, `/api/complaints/${filedAnon.data.refId}/status`, {
      method: 'PATCH',
      ip: '10.88.1.1',
      body: { status: 'Under Investigation', note: 'Follow up note' }
    });
    assert.equal(statusSame.status, 200);
    const statusMailsAfterSame = sentEmails.filter((m) => m.toEmail === 'asha.verified@example.com' && m.subject === 'Update on your request');
    assert.equal(statusMailsAfterSame.length, 1);

    // 5. Talk to Human sends ONLY 1 admin alert for chat:start and ZERO for chat:message
    const chatVisitorJar = new CookieJar();
    await api(chatVisitorJar, '/api/chat/session', { method: 'POST', ip: '10.88.1.4' });
    const visitorSock = io(BASE, {
      auth: { channel: 'visitor' },
      extraHeaders: { Cookie: chatVisitorJar.toHeader() },
      transports: ['websocket']
    });
    await new Promise((resolve, reject) => {
      visitorSock.on('connect', resolve);
      visitorSock.on('connect_error', reject);
    });
    await new Promise((resolve) => visitorSock.emit('chat:start', { language: 'en' }, resolve));
    // Trigger duplicate chat:start AND 2 chat:message events
    await new Promise((resolve) => visitorSock.emit('chat:start', { language: 'en' }, resolve));
    await new Promise((resolve) => visitorSock.emit('chat:message', { text: 'Message 1' }, resolve));
    await new Promise((resolve) => visitorSock.emit('chat:message', { text: 'Message 2' }, resolve));
    await new Promise((r) => setTimeout(r, 150));
    visitorSock.disconnect();

    const adminChatMails = sentEmails.filter(
      (m) => m.toEmail === 'admin.ops.notify@example.com' && m.subject.includes('Human Chat Request')
    );
    assert.equal(adminChatMails.length, 1);
    assert.equal(adminChatMails[0].textContent.includes('Message 1'), false);
    assert.equal(adminChatMails[0].textContent.includes('/admin'), true);

    // 6. When email fails OR quota reached, complaint/status still succeed + queue retries cleanly on recovery
    shouldFailSend = true;
    const statusFailRes = await api(adminJar, `/api/complaints/${filedAnon.data.refId}/status`, {
      method: 'PATCH',
      ip: '10.88.1.1',
      body: { status: 'Filed with Portal' }
    });
    assert.equal(statusFailRes.status, 200);
    assert.equal(statusFailRes.data.status, 'Filed with Portal');

    const queuedAll = await store.listEmailQueueForTests();
    const pendingBefore = queuedAll.filter((q) => q.status === 'pending' && q.kind === 'victim_status');
    assert.ok(pendingBefore.length >= 1);

    // Simulate due retry time & Brevo recovery
    for (const qItem of pendingBefore) {
      await store.rescheduleEmailQueue(qItem._id, {
        attempts: qItem.attempts,
        reason: qItem.lastReason,
        nextAttemptAt: new Date(Date.now() - 1000).toISOString(),
        failed: false
      });
    }
    shouldFailSend = false;
    const retryRes = await processPendingEmailQueue();
    assert.ok(retryRes.sent >= 1);
    assert.ok(sentEmails.some((m) => m.toEmail === 'asha.verified@example.com' && m.textContent.includes('Filed with Portal')));
  } finally {
    env.ADMIN_NOTIFY_EMAIL = prevNotifyEmail;
    setEmailSenderForTests(null);
  }
});
