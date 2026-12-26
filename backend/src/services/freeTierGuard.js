import { env } from '../config/env.js';

function getUtcDateKey() {
  return new Date().toISOString().slice(0, 10);
}

const state = {
  dateKey: getUtcDateKey(),
  usage: {
    email: 0,
    gemini: 0,
    groq: 0
  },
  tripped: {
    email: false,
    gemini: false,
    groq: false
  },
  limits: {
    email: env.FREE_EMAIL_DAILY_LIMIT,
    gemini: env.FREE_GEMINI_DAILY_LIMIT,
    groq: env.FREE_GROQ_DAILY_LIMIT
  }
};

function rolloverIfNeeded() {
  const today = getUtcDateKey();
  if (state.dateKey !== today) {
    state.dateKey = today;
    state.usage = { email: 0, gemini: 0, groq: 0 };
    state.tripped = { email: false, gemini: false, groq: false };
  }
}

export function canUseFreeTier(service) {
  rolloverIfNeeded();
  if (!(service in state.usage)) return false;
  if (state.tripped[service]) return false;
  return state.usage[service] < state.limits[service];
}

export function recordFreeTierUse(service) {
  rolloverIfNeeded();
  if (!(service in state.usage)) return;
  state.usage[service] += 1;
  if (state.usage[service] >= state.limits[service]) {
    state.tripped[service] = true;
  }
}

export function tripFreeTierLimit(service, reason = 'quota_reached') {
  rolloverIfNeeded();
  if (!(service in state.tripped)) return;
  state.tripped[service] = true;
  console.warn(`[FreeTierGuard] Hard-stopped external ${service} calls for ${state.dateKey} (${reason}) — no paid fallback.`);
}

export function getFreeTierStatus() {
  rolloverIfNeeded();
  return {
    paidServicesEnabled: false,
    smsOtpEnabled: false,
    cardRequired: false,
    dateKey: state.dateKey,
    services: {
      email: {
        provider: env.BREVO_API_KEY ? 'brevo-free' : 'local-dev-console',
        usedToday: state.usage.email,
        dailyLimit: state.limits.email,
        limitReached: state.tripped.email || state.usage.email >= state.limits.email
      },
      gemini: {
        provider: env.GEMINI_API_KEY ? 'gemini-free' : 'disabled',
        usedToday: state.usage.gemini,
        dailyLimit: state.limits.gemini,
        limitReached: state.tripped.gemini || state.usage.gemini >= state.limits.gemini
      },
      groq: {
        provider: env.GROQ_API_KEY ? 'groq-free' : 'disabled',
        usedToday: state.usage.groq,
        dailyLimit: state.limits.groq,
        limitReached: state.tripped.groq || state.usage.groq >= state.limits.groq
      }
    }
  };
}

export function resetFreeTierForTests(limitOverrides = {}) {
  state.dateKey = getUtcDateKey();
  state.usage = { email: 0, gemini: 0, groq: 0 };
  state.tripped = { email: false, gemini: false, groq: false };
  state.limits = {
    email: limitOverrides.email ?? env.FREE_EMAIL_DAILY_LIMIT,
    gemini: limitOverrides.gemini ?? env.FREE_GEMINI_DAILY_LIMIT,
    groq: limitOverrides.groq ?? env.FREE_GROQ_DAILY_LIMIT
  };
}
