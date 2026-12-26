import { io } from 'socket.io-client';

export const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/+$/, '');

let cachedCsrfToken = '';
let pendingCsrfPromise = null;

export function apiUrl(path) {
  return `${BACKEND_URL}${path}`;
}

function readCookie(name) {
  try {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

export function setClientCsrfToken(token) {
  if (token) cachedCsrfToken = token;
}

export async function ensureCsrfToken() {
  const fromCookie = readCookie('raksha_csrf');
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) return cachedCsrfToken;
  if (pendingCsrfPromise) return pendingCsrfPromise;

  pendingCsrfPromise = fetch(apiUrl('/api/csrf'), { credentials: 'include' })
    .then((res) => res.json().catch(() => ({})))
    .then((data) => {
      if (data.csrfToken) cachedCsrfToken = data.csrfToken;
      return cachedCsrfToken;
    })
    .finally(() => {
      pendingCsrfPromise = null;
    });

  return pendingCsrfPromise;
}

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const upperMethod = method.toUpperCase();
  const isMutating = upperMethod !== 'GET' && upperMethod !== 'HEAD' && upperMethod !== 'OPTIONS';

  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (isMutating) {
    headers['X-CSRF-Token'] = await ensureCsrfToken();
  }

  let res = await fetch(apiUrl(path), {
    method: upperMethod,
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  // Transparently refresh CSRF once if stale cookie/token
  if (res.status === 403 && isMutating) {
    const errPreview = await res.clone().json().catch(() => ({}));
    if (String(errPreview.error || '').toLowerCase().includes('csrf')) {
      cachedCsrfToken = '';
      const fresh = await ensureCsrfToken();
      headers['X-CSRF-Token'] = fresh;
      res = await fetch(apiUrl(path), {
        method: upperMethod,
        credentials: 'include',
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
    }
  }

  const data = await res.json().catch(() => ({}));
  if (data.csrfToken) {
    cachedCsrfToken = data.csrfToken;
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function createRoleSocket(channel = 'visitor') {
  return io(BACKEND_URL || undefined, {
    withCredentials: true,
    auth: { channel },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000
  });
}

export const safeLocal = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // ignore
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
};
