/**
 * Session and layout helpers shared by every page:
 * who is logged in, how the header looks, and how protected pages redirect.
 */

import { apiFetch, authApi, clearSession, getStoredUser, getToken, updateStoredUser } from './api.js';
import { esc, initials } from './ui.js';

export function isLoggedIn() {
  return Boolean(getToken());
}

export function currentUser() {
  return getStoredUser();
}

/** Sends the visitor to the login page, remembering where they wanted to go. */
export function redirectToLogin(nextUrl = window.location.pathname + window.location.search) {
  window.location.replace(`/login.html?next=${encodeURIComponent(nextUrl)}`);
}

/** Call at the top of any protected page. Returns true when the user may stay. */
export function requireAuth() {
  if (!isLoggedIn()) {
    redirectToLogin();
    return false;
  }
  return true;
}

/**
 * Refreshes the stored profile from the API. If the token has expired the
 * session is cleared, so the header does not keep showing a stale user.
 */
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

/**
 * Ends the session and sends the visitor to the login page.
 * Used whenever the API answers 401: without clearing the stored token, the
 * login page would bounce the user straight back to the protected page and the
 * two would loop until the browser gives up.
 */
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

/** Renders the login/signup buttons or the signed-in user chip. */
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

/**
 * Wires up everything that is identical on every page: the mobile menu,
 * the footer year, the active nav link and the auth area.
 */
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

  // Keep the header honest if the token expired while the tab was open.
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
