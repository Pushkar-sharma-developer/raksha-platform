import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { store } from '../db/store.js';

export const COOKIE_NAMES = {
  user: 'raksha_user_sid',
  agent: 'raksha_agent_sid',
  admin: 'raksha_admin_sid',
  chat: 'raksha_chat_sid',
  receipt: 'raksha_receipt_sid',
  csrf: 'raksha_csrf'
};

const ROLE_TTL_SECONDS = {
  admin: 4 * 3600,
  agent: 8 * 3600,
  user: 24 * 3600,
  chat: 12 * 3600,
  receipt: 2 * 3600
};

export function parseCookies(cookieHeader = '') {
  const out = {};
  if (!cookieHeader) return out;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function createCsrfToken() {
  const nonce = crypto.randomBytes(16).toString('hex');
  const sig = crypto.createHmac('sha256', env.CSRF_SECRET).update(nonce).digest('hex').slice(0, 24);
  return `${nonce}.${sig}`;
}

export function verifyCsrfTokenFormat(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;
  const expected = crypto.createHmac('sha256', env.CSRF_SECRET).update(nonce).digest('hex').slice(0, 24);
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function cookieBaseOptions(maxAgeMs, httpOnly = true) {
  return {
    httpOnly,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
    maxAge: maxAgeMs
  };
}

export function ensureCsrfCookie(req, res) {
  const cookies = parseCookies(req.headers.cookie || '');
  const existing = cookies[COOKIE_NAMES.csrf];
  if (verifyCsrfTokenFormat(existing)) return existing;
  const fresh = createCsrfToken();
  res.cookie(COOKIE_NAMES.csrf, fresh, cookieBaseOptions(24 * 3600 * 1000, false));
  return fresh;
}

export function signRoleJwt({ role, sub, name = '', email = '', username = '', sessionId = '' }) {
  const jti = crypto.randomUUID();
  const expiresIn = ROLE_TTL_SECONDS[role] || 3600;
  const issuedAtMs = Date.now();
  return {
    jti,
    expiresIn,
    token: jwt.sign(
      {
        jti,
        role,
        sub,
        issuedAtMs,
        ...(name ? { name } : {}),
        ...(email ? { email } : {}),
        ...(username ? { username } : {}),
        ...(sessionId ? { sessionId } : {})
      },
      env.JWT_SECRET,
      { expiresIn }
    )
  };
}

export function issueRoleSession(res, payload) {
  const { token, expiresIn } = signRoleJwt(payload);
  const cookieName = COOKIE_NAMES[payload.role];
  res.cookie(cookieName, token, cookieBaseOptions(expiresIn * 1000, true));

  const csrfToken = createCsrfToken();
  res.cookie(COOKIE_NAMES.csrf, csrfToken, cookieBaseOptions(24 * 3600 * 1000, false));
  return { csrfToken };
}

export async function issueReceiptSession(req, res, refId) {
  const cleanRef = String(refId || '').trim().toUpperCase();
  if (!cleanRef) return;
  let existingRefs = [];
  const cookies = parseCookies(req.headers.cookie || '');
  const prevToken = cookies[COOKIE_NAMES.receipt];
  if (prevToken) {
    try {
      const decoded = jwt.verify(prevToken, env.JWT_SECRET);
      if (decoded?.role === 'receipt' && Array.isArray(decoded.refIds)) {
        existingRefs = decoded.refIds.filter((r) => typeof r === 'string');
      }
    } catch {
      existingRefs = [];
    }
  }
  const refIds = Array.from(new Set([...existingRefs, cleanRef])).slice(-15);
  const jti = crypto.randomUUID();
  const expiresIn = ROLE_TTL_SECONDS.receipt;
  const token = jwt.sign({ jti, role: 'receipt', sub: 'receipt_holder', refIds }, env.JWT_SECRET, { expiresIn });
  res.cookie(COOKIE_NAMES.receipt, token, cookieBaseOptions(expiresIn * 1000, true));
}

export async function verifyReceiptSessionAccess(cookieHeader, refId) {
  const cleanRef = String(refId || '').trim().toUpperCase();
  const cookies = parseCookies(cookieHeader || '');
  const token = cookies[COOKIE_NAMES.receipt];
  if (!token || !cleanRef) return false;
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (!decoded || decoded.role !== 'receipt') return false;
    if (decoded.jti && (await store.isTokenRevoked(decoded.jti))) return false;
    return Array.isArray(decoded.refIds) && decoded.refIds.includes(cleanRef);
  } catch {
    return false;
  }
}

export async function clearRoleSession(req, res, role) {
  const cookieName = COOKIE_NAMES[role];
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[cookieName];

  if (token) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET);
      if (decoded?.jti) {
        await store.revokeToken(decoded.jti, decoded.exp ? decoded.exp * 1000 : Date.now() + 86400 * 1000);
      }
    } catch {
      // Ignore expired/malformed token during logout
    }
  }

  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/'
  });
}

export async function verifyRoleCredential(cookieHeader, role) {
  const cookies = parseCookies(cookieHeader || '');
  const token = cookies[COOKIE_NAMES[role]];
  if (!token) return null;

  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (!decoded || decoded.role !== role) return null;

  if (decoded.jti && (await store.isTokenRevoked(decoded.jti))) {
    return null;
  }

  const iatMs = typeof decoded.issuedAtMs === 'number' ? decoded.issuedAtMs : (decoded.iat || 0) * 1000;

  if (role === 'user') {
    const user = await store.findUserById(decoded.sub);
    if (!user || (user.sessionInvalidBefore && iatMs < user.sessionInvalidBefore)) return null;
    return { decoded, entity: user };
  }

  if (role === 'agent') {
    const agent = await store.findAgentById(decoded.sub);
    if (!agent || agent.active === false || (agent.sessionInvalidBefore && iatMs < agent.sessionInvalidBefore)) {
      return null;
    }
    return { decoded, entity: agent };
  }

  if (role === 'admin') {
    return { decoded, entity: { username: decoded.username || env.ADMIN_USERNAME } };
  }

  if (role === 'chat') {
    return { decoded, entity: { sessionId: decoded.sessionId } };
  }

  return null;
}

export async function optionalUserAuth(req, _res, next) {
  try {
    const verified = await verifyRoleCredential(req.headers.cookie || '', 'user');
    if (verified) req.user = verified.entity;
  } catch {
    // Ignore expired optional user session
  }
  return next();
}

export function requireAuth(allowedRoles) {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return async (req, res, next) => {
    const cookieHeader = req.headers.cookie || '';

    for (const role of roles) {
      try {
        const verified = await verifyRoleCredential(cookieHeader, role);
        if (verified) {
          req.authRole = role;
          req.authTokenPayload = verified.decoded;
          if (role === 'user') req.user = verified.entity;
          if (role === 'agent') req.agent = verified.entity;
          if (role === 'admin') req.admin = verified.entity;
          return next();
        }
      } catch {
        // Try next role or return 401
      }
    }

    return res.status(401).json({ error: 'Authentication required or session expired.' });
  };
}

// Double-submit HMAC CSRF protection for state-changing HTTP requests
export function requireCsrf(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const cookies = parseCookies(req.headers.cookie || '');
  const cookieCsrf = cookies[COOKIE_NAMES.csrf];
  const headerCsrf = req.headers['x-csrf-token'];

  if (
    !cookieCsrf ||
    !headerCsrf ||
    typeof headerCsrf !== 'string' ||
    cookieCsrf.length !== headerCsrf.length ||
    !crypto.timingSafeEqual(Buffer.from(cookieCsrf), Buffer.from(headerCsrf)) ||
    !verifyCsrfTokenFormat(cookieCsrf)
  ) {
    return res.status(403).json({ error: 'CSRF validation failed. Please refresh and try again.' });
  }

  return next();
}

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.LOGIN_RATE_LIMIT_MAX || 12),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes before trying again.' }
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 35),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication requests. Please try again shortly.' }
});

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false
});
