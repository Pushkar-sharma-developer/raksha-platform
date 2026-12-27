import crypto from 'node:crypto';
import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const devEphemeralSecret = isProd ? '' : crypto.randomBytes(32).toString('hex');

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24)) {
  console.warn('[SECURITY WARN] JWT_SECRET should be at least 24 random characters in production.');
}

const rawAdminPassword = (process.env.ADMIN_PASSWORD || '').trim();
if (!rawAdminPassword) {
  console.warn(
    isProd
      ? '[SECURITY WARN] ADMIN_PASSWORD is missing in production.'
      : '[AUTH WARN] ADMIN_PASSWORD is not set; create backend/.env from backend/.env.example to enable Admin login locally.'
  );
} else if (isProd && rawAdminPassword.length < 12) {
  console.warn('[SECURITY WARN] ADMIN_PASSWORD is shorter than 12 characters in production.');
}

export const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: nodeEnv,
  IS_PROD: isProd,
  JWT_SECRET: process.env.JWT_SECRET || devEphemeralSecret,
  CSRF_SECRET: process.env.CSRF_SECRET || process.env.JWT_SECRET || devEphemeralSecret,
  MONGODB_URI: (process.env.MONGODB_URI || '').trim(),
  ADMIN_USERNAME: (process.env.ADMIN_USERNAME || 'admin').trim(),
  ADMIN_PASSWORD: rawAdminPassword,
  ADMIN_NOTIFY_EMAIL: (process.env.ADMIN_NOTIFY_EMAIL || '').trim().toLowerCase(),
  PUBLIC_APP_URL: (process.env.PUBLIC_APP_URL || 'https://raksha.website').trim().replace(/\/+$/, ''),
  ALLOWED_ORIGINS: (
    process.env.FRONTEND_ORIGIN ||
    'http://localhost:5173,http://127.0.0.1:5173,https://raksha.website,https://www.raksha.website'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  COOKIE_SECURE: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : isProd,
  COOKIE_SAMESITE: process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax'),
  LOCATION_RETENTION_DAYS: Math.max(1, Math.min(90, Number(process.env.LOCATION_RETENTION_DAYS || 30))),
  CASE_ARCHIVE_RETENTION_DAYS: Math.max(7, Math.min(365, Number(process.env.CASE_ARCHIVE_RETENTION_DAYS || 30))),
  BREVO_API_KEY: (process.env.BREVO_API_KEY || '').trim(),
  BREVO_SENDER_EMAIL: (process.env.BREVO_SENDER_EMAIL || 'raksha.india.support@gmail.com').trim(),
  BREVO_SENDER_NAME: (process.env.BREVO_SENDER_NAME || 'R.A.K.S.H.A Support').trim(),
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GROQ_API_KEY: (process.env.GROQ_API_KEY || '').trim(),
  // Strict zero-cost free-tier daily hard-stop caps (stop instead of charging)
  FREE_EMAIL_DAILY_LIMIT: Math.max(1, Math.min(290, Number(process.env.FREE_EMAIL_DAILY_LIMIT || 250))),
  FREE_GEMINI_DAILY_LIMIT: Math.max(1, Math.min(1000, Number(process.env.FREE_GEMINI_DAILY_LIMIT || 350))),
  FREE_GROQ_DAILY_LIMIT: Math.max(1, Math.min(1000, Number(process.env.FREE_GROQ_DAILY_LIMIT || 350))),
  PAID_SERVICES_ENABLED: false,
  SMS_OTP_ENABLED: false
};

const SENSITIVE_KEY_RE = /(password|pass|secret|token|cookie|authorization|otp|pin|description|evidence|bio)/i;

export function redactError(err) {
  if (!err) return 'Unknown error';
  const msg = String(err.message || err);
  return msg
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/(password|otp|pin|token|secret)=[^&\s]+/gi, '$1=[REDACTED]');
}

export function sanitizeAuditMetadata(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_RE.test(k)) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizeAuditMetadata(v);
    } else {
      clean[k] = typeof v === 'string' ? v.slice(0, 180) : v;
    }
  }
  return clean;
}
