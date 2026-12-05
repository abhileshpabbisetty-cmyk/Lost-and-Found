/**
 * Admin dashboard: statistics, claim moderation and listing management.
 * Everything on this page is served by /api/admin/*, which requires the admin role.
 */

import { adminApi, authApi } from '../api.js';
import { endSession, initLayout, isLoggedIn } from '../auth.js';
import { esc, formatDate, statusBadge, toast, typeBadge } from '../ui.js';

initLayout('admin');

const gate = document.getElementById('authGate');
const gateMessage = document.getElementById('gateMessage');
const panel = document.getElementById('adminPanel');

const ITEM_STATUSES = ['open', 'claimed', 'returned', 'closed'];

function setStat(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value ?? 0);
}

/** Bar chart drawn as SVG: the CSP forbids inline styles, so attributes it is. */
function renderTrend(trend) {
  const host = document.getElementById('trendChart');
  if (!host || !Array.isArray(trend) || trend.length === 0) return;

  const max = Math.max(1, ...trend.map((point) => point.count));
  const barWidth = 100 / trend.length;
  const height = 40;

  const bars = trend
    .map((point, index) => {
      const h = (point.count / max) * (height - 6);
      const x = index * barWidth + barWidth * 0.15;
      const w = barWidth * 0.7;
      return `<rect class="chart-bar" x="${x.toFixed(2)}" y="${(height - h).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="1">
        <title>${esc(point.date)}: ${point.count} listing${point.count === 1 ? '' : 's'}</title>
      </rect>`;
    })
    .join('');

  host.innerHTML = `<svg viewBox="0 0 100 ${height}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>
    <div class="chart-axis">
      <span>${esc(trend[0].date.slice(5))}</span>
      <span>${esc(trend[trend.length - 1].date.slice(5))}</span>
    </div>`;

  const total = trend.reduce((sum, point) => sum + point.count, 0);
  document.getElementById('chartSummary').textContent = `${total} new listing${total === 1 ? '' : 's'} in this period`;
}

function renderBreakdown(tbodyId, rows, key) {
  const body = document.getElementById(tbodyId);
  if (!body) return;
  if (!rows || rows.length === 0) {
    body.innerHTML = '<tr><td colspan="2" class="text-muted">No data yet</td></tr>';
    return;
  }
  body.innerHTML = rows
    .map((row) => `<tr><td>${esc(row[key])}</td><td>${row.count}</td></tr>`)
    .join('');
}

async function loadStats() {
  const { totals, trend, byCategory, byLocation } = await adminApi.stats();

  setStat('statItems', totals.items);
  setStat('statLost', totals.lost);
  setStat('statFound', totals.found);
  setStat('statReturned', totals.returned);
  setStat('statUsers', totals.users);
  setStat('statClaims', totals.claims);
  setStat('statPending', totals.pendingClaims);

  renderTrend(trend);
  renderBreakdown('categoryBody', byCategory, 'category');
  renderBreakdown('locationBody', byLocation, 'location');
}

async function loadClaims() {
  const body = document.getElementById('adminClaimsBody');
  const status = document.getElementById('claimFilter').value;
  body.innerHTML = '<tr><td colspan="5" class="text-muted">Loading...</td></tr>';

  try {
    const { claims } = await adminApi.claims({ status });
    if (claims.length === 0) {
      body.innerHTML = '<tr><td colspan="5" class="text-muted">No claims match this filter</td></tr>';
      return;
    }
    body.innerHTML = claims
      .map(
        (claim) => `
        <tr>
          <td><a href="/item.html?id=${encodeURIComponent(claim.itemId)}"><strong>${esc(claim.itemTitle)}</strong></a></td>
          <td>
            <strong>${esc(claim.claimant.name)}</strong>
            <div class="text-muted text-sm">${esc(claim.claimant.email)}</div>
          </td>
          <td class="text-sm">${esc(claim.message)}</td>
          <td>${statusBadge(claim.status)}</td>
          <td>${esc(formatDate(claim.createdAt))}</td>
        </tr>`
      )
      .join('');
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    body.innerHTML = `<tr><td colspan="5" class="text-muted">${esc(err.message)}</td></tr>`;
  }
}

async function loadItems() {
  const body = document.getElementById('adminItemsBody');
  const status = document.getElementById('itemStatusFilter').value;
  body.innerHTML = '<tr><td colspan="6" class="text-muted">Loading...</td></tr>';

  try {
    const data = await adminApi.items({ status, limit: 20 });
    const { items, pagination } = data;

    document.getElementById('adminItemsCount').textContent = `${pagination.total} listing${pagination.total === 1 ? '' : 's'} in total`;

    if (items.length === 0) {
      body.innerHTML = '<tr><td colspan="6" class="text-muted">No listings match this filter</td></tr>';
      return;
    }

    body.innerHTML = items
      .map(
        (item) => `
        <tr>
          <td><a href="/item.html?id=${encodeURIComponent(item.id)}"><strong>${esc(item.title)}</strong></a>
            <div class="text-muted text-sm">${esc(item.category)} &middot; ${esc(item.location)}</div>
          </td>
          <td>${typeBadge(item.type)}</td>
          <td class="text-sm">${esc(item.owner?.name || '—')}</td>
          <td>
            <label class="visually-hidden" for="status-${esc(item.id)}">Status for ${esc(item.title)}</label>
            <select class="select select-sm" id="status-${esc(item.id)}" data-item="${esc(item.id)}" data-previous="${esc(item.status)}">
              ${ITEM_STATUSES.map(
                (value) => `<option value="${value}" ${value === item.status ? 'selected' : ''}>${value}</option>`
              ).join('')}
            </select>
          </td>
          <td>${esc(formatDate(item.createdAt))}</td>
          <td><a class="btn btn-ghost btn-sm" href="/item.html?id=${encodeURIComponent(item.id)}">View</a></td>
        </tr>`
      )
      .join('');

    body.querySelectorAll('[data-item]').forEach((select) => {
      select.addEventListener('change', () => updateStatus(select, select.dataset.item, select.value));
    });
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    body.innerHTML = `<tr><td colspan="6" class="text-muted">${esc(err.message)}</td></tr>`;
  }
}

async function updateStatus(select, itemId, status) {
  const previous = select.dataset.previous || 'open';
  select.disabled = true;
  try {
    await adminApi.updateItemStatus(itemId, status);
    select.dataset.previous = status;
    toast(`Status changed to ${status}`);
    await loadStats();
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    select.value = previous;
    toast(err.message, 'error');
  } finally {
    select.disabled = false;
  }
}

async function boot() {
  if (!isLoggedIn()) {
    gate.hidden = false;
    panel.hidden = true;
    return;
  }

  try {
    const { user } = await authApi.me();
    if (user.role !== 'admin') {
      gate.hidden = false;
      panel.hidden = true;
      gateMessage.textContent = 'You are signed in, but this page is only available to administrators.';
      return;
    }
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    gateMessage.textContent = err.message;
    gate.hidden = false;
    return;
  }

  gate.hidden = true;
  panel.hidden = false;

  document.getElementById('claimFilter').addEventListener('change', loadClaims);
  document.getElementById('itemStatusFilter').addEventListener('change', loadItems);
  document.getElementById('refreshBtn').addEventListener('click', () => {
    Promise.all([loadStats(), loadClaims(), loadItems()]).then(() => toast('Dashboard refreshed'));
  });

  await Promise.all([loadStats(), loadClaims(), loadItems()]);
}

boot();
