import { apiFetch, authApi, clearSession, getStoredUser, getToken, updateStoredUser } from './api.js';
import { esc, initials } from './ui.js';

export function isLoggedIn() {
  return Boolean(getToken());
}

export function currentUser() {
  return getStoredUser();
}

export function redirectToLogin(nextUrl = window.location.pathname + window.location.search) {
  window.location.replace(`/login.html?next=${encodeURIComponent(nextUrl)}`);
}

export function requireAuth() {
  if (!isLoggedIn()) {
    redirectToLogin();
    return false;
  }
  return true;
}

export async function refreshUser() {
  if (!isLoggedIn()) return null;
  try {
    const data = await authApi.me();
    updateStoredUser(data.user);
    return data.user;
  } catch (err) {
    if (err.status === 401) {
      clearSession();
      return null;
    }
    return getStoredUser();
  }
}

export function endSession(message) {
  clearSession();
  const next = window.location.pathname + window.location.search;
  const suffix = message ? `&reason=${encodeURIComponent(message)}` : '';
  window.location.replace(`/login.html?next=${encodeURIComponent(next)}${suffix}`);
}

export async function logout() {
  await authApi.logout();
  clearSession();
  window.location.href = '/index.html';
}

function renderAuthArea() {
  const area = document.getElementById('authArea');
  if (!area) return;

  const user = getStoredUser();
  if (user && getToken()) {
    area.innerHTML = `
      ${user.role === 'admin' ? '<a class="nav-link" href="/admin.html" data-nav="admin">Admin</a>' : ''}
      <span class="chip" title="${esc(user.email)}">${esc(initials(user.name))} &middot; ${esc(user.name)}</span>
      <button class="btn btn-ghost btn-sm" type="button" id="navLogout">Log out</button>`;
    const btn = document.getElementById('navLogout');
    if (btn) btn.addEventListener('click', logout);
  } else {
    area.innerHTML = `
      <a class="btn btn-ghost btn-sm" href="/login.html">Log in</a>
      <a class="btn btn-sm" href="/register.html">Sign up</a>`;
  }
}

export function initLayout(activeNav) {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === activeNav) {
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'page');
    }
  });

  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('primaryNav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  renderAuthArea();

  if (getToken()) {
    apiFetch('/auth/me')
      .then((data) => {
        updateStoredUser(data.user);
        renderAuthArea();
      })
      .catch((err) => {
        if (err.status === 401) {
          clearSession();
          renderAuthArea();
        }
      });
  }
}

export { renderAuthArea };
