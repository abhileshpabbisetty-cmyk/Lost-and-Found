const TOKEN_KEY = 'clf.token';
const USER_KEY = 'clf.user';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (_err) {
    return null;
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_err) {
    return null;
  }
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function updateStoredUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export async function apiFetch(path, options = {}) {
  const { method = 'GET', body, formData, skipAuth = false } = options;

  const headers = {};
  const token = getToken();
  if (token && !skipAuth) headers.Authorization = `Bearer ${token}`;

  let payloadBody;
  if (formData) {
    payloadBody = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payloadBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: payloadBody });
  } catch (_err) {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (_err) {
    payload = null;
  }

  if (!response.ok) {
    throw new ApiError(
      (payload && payload.message) || `Request failed with status ${response.status}`,
      response.status,
      payload && payload.errors
    );
  }

  return payload ? payload.data : null;
}

export const authApi = {
  register: (body) => apiFetch('/auth/register', { method: 'POST', body, skipAuth: true }),
  login: (body) => apiFetch('/auth/login', { method: 'POST', body, skipAuth: true }),
  logout: () => apiFetch('/auth/logout', { method: 'POST' }).catch(() => null),
  me: () => apiFetch('/auth/me'),
  updateMe: (body) => apiFetch('/auth/me', { method: 'PATCH', body }),
};

export const itemsApi = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, value);
    });
    const qs = query.toString();
    return apiFetch(`/items${qs ? `?${qs}` : ''}`);
  },
  mine: () => apiFetch('/items/mine'),
  get: (id) => apiFetch(`/items/${encodeURIComponent(id)}`),
  create: (formData) => apiFetch('/items', { method: 'POST', formData }),
  update: (id, formData) => apiFetch(`/items/${encodeURIComponent(id)}`, { method: 'PATCH', formData }),
  remove: (id) => apiFetch(`/items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const claimsApi = {
  create: (itemId, body) =>
    apiFetch(`/items/${encodeURIComponent(itemId)}/claims`, { method: 'POST', body }),
  mine: () => apiFetch('/claims/mine'),
  received: () => apiFetch('/claims/received'),
  review: (id, body) => apiFetch(`/claims/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
};

export const adminApi = {
  stats: () => apiFetch('/admin/stats'),
  items: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, value);
    });
    const qs = query.toString();
    return apiFetch(`/admin/items${qs ? `?${qs}` : ''}`);
  },
  updateItemStatus: (id, status) =>
    apiFetch(`/admin/items/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } }),
  claims: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, value);
    });
    const qs = query.toString();
    return apiFetch(`/admin/claims${qs ? `?${qs}` : ''}`);
  },
};

export const metaApi = {
  options: () => apiFetch('/meta/options', { skipAuth: true }),
};
