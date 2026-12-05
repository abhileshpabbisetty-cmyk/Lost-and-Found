/** User dashboard: profile, personal statistics and management of own listings. */

import { authApi, claimsApi, itemsApi } from '../api.js';
import { endSession, initLayout, isLoggedIn, logout } from '../auth.js';
import {
  esc,
  formatDate,
  initials,
  hideAlert,
  showAlert,
  statusBadge,
  toast,
  typeBadge,
} from '../ui.js';
import { updateStoredUser } from '../api.js';

initLayout('dashboard');

const gate = document.getElementById('authGate');
const panel = document.getElementById('dashPanel');
const tbody = document.getElementById('listingsBody');
const emptyBox = document.getElementById('listingsEmpty');
const countEl = document.getElementById('listingsCount');

let user = null;
let myItems = [];

function setStat(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

function renderUser() {
  document.getElementById('userName').textContent = user.name;
  document.getElementById('userMeta').textContent = [user.email, user.department].filter(Boolean).join(' · ');
  document.getElementById('avatarInitial').textContent = initials(user.name);

  document.getElementById('pName').value = user.name || '';
  document.getElementById('pDepartment').value = user.department || '';
  document.getElementById('pPhone').value = user.phone || '';
  document.getElementById('pEmail').value = user.email || '';
}

function renderStats() {
  setStat('myTotal', myItems.length);
  setStat('myLost', myItems.filter((item) => item.type === 'lost').length);
  setStat('myFound', myItems.filter((item) => item.type === 'found').length);
  setStat('myReturned', myItems.filter((item) => item.status === 'returned').length);
}

function renderListings() {
  countEl.textContent = `${myItems.length} listing${myItems.length === 1 ? '' : 's'}`;

  if (myItems.length === 0) {
    tbody.innerHTML = '';
    emptyBox.hidden = false;
    emptyBox.innerHTML = `
      <div class="empty">
        <h3>No listings yet</h3>
        <p>Report a lost or found item and it will appear here.</p>
        <a class="btn" href="/report.html">Create your first listing</a>
      </div>`;
    return;
  }

  emptyBox.hidden = true;
  tbody.innerHTML = myItems
    .map(
      (item) => `
      <tr>
        <td>
          <a href="/item.html?id=${encodeURIComponent(item.id)}"><strong>${esc(item.title)}</strong></a>
          <div class="text-muted text-sm">${esc(item.category)}</div>
        </td>
        <td>${typeBadge(item.type)}</td>
        <td>${statusBadge(item.status)}</td>
        <td>${esc(item.location)}</td>
        <td>${esc(formatDate(item.createdAt))}</td>
        <td>
          <div class="actions-cell">
            <a class="btn btn-ghost btn-sm" href="/report.html?id=${encodeURIComponent(item.id)}">Edit</a>
            <button class="btn btn-danger btn-sm" type="button" data-delete="${esc(item.id)}">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => removeItem(btn.dataset.delete, btn));
  });
}

async function removeItem(id, btn) {
  const item = myItems.find((entry) => entry.id === id);
  const sure = window.confirm(`Delete "${item ? item.title : 'this listing'}"? This cannot be undone.`);
  if (!sure) return;

  btn.disabled = true;
  try {
    await itemsApi.remove(id);
    myItems = myItems.filter((entry) => entry.id !== id);
    renderListings();
    renderStats();
    toast('Listing deleted');
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    btn.disabled = false;
    toast(err.message, 'error');
  }
}

function wireTabs() {
  const tabs = [
    { tab: document.getElementById('tab-listings'), panel: document.getElementById('panel-listings'), onShow: null },
    { tab: document.getElementById('tab-myclaims'), panel: document.getElementById('panel-myclaims'), onShow: loadMyClaims },
    { tab: document.getElementById('tab-received'), panel: document.getElementById('panel-received'), onShow: loadReceivedClaims },
    { tab: document.getElementById('tab-profile'), panel: document.getElementById('panel-profile'), onShow: null },
  ];

  const select = (entry) => {
    tabs.forEach((other) => {
      const selected = other === entry;
      other.tab.setAttribute('aria-selected', String(selected));
      other.tab.tabIndex = selected ? 0 : -1;
      other.panel.hidden = !selected;
    });
    if (entry.onShow) entry.onShow();
  };

  tabs.forEach((entry, index) => {
    entry.tab.addEventListener('click', () => select(entry));

    // A tablist must be operable from the keyboard: arrows move between tabs.
    entry.tab.addEventListener('keydown', (event) => {
      const keys = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity };
      if (!(event.key in keys)) return;
      event.preventDefault();

      let target;
      if (event.key === 'Home') target = 0;
      else if (event.key === 'End') target = tabs.length - 1;
      else target = (index + keys[event.key] + tabs.length) % tabs.length;

      select(tabs[target]);
      tabs[target].tab.focus();
    });
  });

  tabs[0].tab.tabIndex = 0;
}

function wireProfileForm() {
  const form = document.getElementById('profileForm');
  const errorBox = document.getElementById('profileError');
  const successBox = document.getElementById('profileSuccess');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(errorBox);
    hideAlert(successBox);

    const fields = form.elements;
    const payload = {
      name: fields.name.value.trim(),
      department: fields.department.value.trim(),
      phone: fields.phone.value.trim(),
    };

    if (payload.name.length < 2) {
      showAlert(errorBox, 'Name must be at least 2 characters long');
      return;
    }

    try {
      const data = await authApi.updateMe(payload);
      user = data.user;
      updateStoredUser(user);
      renderUser();
      showAlert(successBox, 'Profile updated');
      toast('Profile updated');
    } catch (err) {
      if (err.status === 401) return endSession('Your session ended. Please log in again.');
      showAlert(errorBox, err.message);
      return;
    }
  });
}

/** Re-fetches the user's listings after something changes them. */
async function loadListings() {
  const listings = await itemsApi.mine();
  myItems = listings.items;
  renderListings();
  renderStats();
}

function claimRowStatus(claim) {
  return statusBadge(claim.status);
}

async function loadMyClaims() {
  const body = document.getElementById('myClaimsBody');
  const emptyBox = document.getElementById('myClaimsEmpty');
  if (!body) return;

  body.innerHTML = '<tr><td colspan="4" class="text-muted">Loading...</td></tr>';
  try {
    const { claims } = await claimsApi.mine();
    if (claims.length === 0) {
      body.innerHTML = '';
      emptyBox.hidden = false;
      emptyBox.innerHTML = `<div class="empty"><h3>No claims yet</h3><p>When you claim an item someone found, it appears here.</p><a class="btn" href="/browse.html?type=found">Browse found items</a></div>`;
      return;
    }
    emptyBox.hidden = true;
    body.innerHTML = claims
      .map(
        (claim) => `
        <tr>
          <td><a href="/item.html?id=${encodeURIComponent(claim.itemId)}"><strong>${esc(claim.itemTitle)}</strong></a></td>
          <td>${claimRowStatus(claim)}</td>
          <td class="text-sm">${esc(claim.message)}</td>
          <td>${esc(formatDate(claim.createdAt))}</td>
        </tr>`
      )
      .join('');
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    body.innerHTML = `<tr><td colspan="4" class="text-muted">${esc(err.message)}</td></tr>`;
  }
}

async function loadReceivedClaims() {
  const body = document.getElementById('receivedBody');
  const emptyBox = document.getElementById('receivedEmpty');
  if (!body) return;

  body.innerHTML = '<tr><td colspan="5" class="text-muted">Loading...</td></tr>';
  try {
    const { claims } = await claimsApi.received();
    if (claims.length === 0) {
      body.innerHTML = '';
      emptyBox.hidden = false;
      emptyBox.innerHTML = `<div class="empty"><h3>No claims yet</h3><p>Claims on the items you reported as found will appear here.</p></div>`;
      return;
    }
    emptyBox.hidden = true;
    body.innerHTML = claims
      .map(
        (claim) => `
        <tr>
          <td><a href="/item.html?id=${encodeURIComponent(claim.itemId)}"><strong>${esc(claim.itemTitle)}</strong></a></td>
          <td>
            <strong>${esc(claim.claimant.name)}</strong>
            <div class="text-muted text-sm">${esc(claim.claimant.email)}</div>
          </td>
          <td class="text-sm">
            ${esc(claim.message)}
            ${claim.proof ? `<div class="text-muted text-sm">Proof: ${esc(claim.proof)}</div>` : ''}
          </td>
          <td>${claimRowStatus(claim)}</td>
          <td>
            ${
              claim.status === 'pending'
                ? `<div class="actions-cell">
                     <button class="btn btn-sm" type="button" data-approve="${esc(claim.id)}">Approve</button>
                     <button class="btn btn-danger btn-sm" type="button" data-reject="${esc(claim.id)}">Reject</button>
                   </div>`
                : `<span class="text-muted text-sm">${esc(claim.reviewNote || 'Reviewed')}</span>`
            }
          </td>
        </tr>`
      )
      .join('');

    body.querySelectorAll('[data-approve]').forEach((btn) => {
      btn.addEventListener('click', () => reviewClaim(btn.dataset.approve, 'approved', btn));
    });
    body.querySelectorAll('[data-reject]').forEach((btn) => {
      btn.addEventListener('click', () => reviewClaim(btn.dataset.reject, 'rejected', btn));
    });
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    body.innerHTML = `<tr><td colspan="5" class="text-muted">${esc(err.message)}</td></tr>`;
  }
}

async function reviewClaim(id, status, btn) {
  const verb = status === 'approved' ? 'approve' : 'reject';
  if (!window.confirm(`Are you sure you want to ${verb} this claim?`)) return;

  btn.disabled = true;
  try {
    await claimsApi.review(id, { status });
    toast(`Claim ${status}`);
    await Promise.all([loadReceivedClaims(), loadListings()]);
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    btn.disabled = false;
    toast(err.message, 'error');
  }
}

async function boot() {
  if (!isLoggedIn()) {
    gate.hidden = false;
    panel.hidden = true;
    return;
  }

  gate.hidden = true;
  panel.hidden = false;
  wireTabs();
  wireProfileForm();
  document.getElementById('logoutBtn').addEventListener('click', logout);

  try {
    const [me, listings] = await Promise.all([authApi.me(), itemsApi.mine()]);
    user = me.user;
    updateStoredUser(user);
    myItems = listings.items;

    renderUser();
    renderListings();
    renderStats();
  } catch (err) {
    if (err.status === 401) {
      endSession('Your session ended. Please log in again.');
      return;
    }
    toast(err.message, 'error');
  }
}

boot();
