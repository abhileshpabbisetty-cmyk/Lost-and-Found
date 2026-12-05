/** Item detail page: full listing, owner card and owner/admin actions. */

import { itemsApi } from '../api.js';
import { currentUser, endSession, initLayout } from '../auth.js';
import {
  emptyState,
  esc,
  formatDate,
  formatDateTime,
  initials,
  relativeTime,
  statusBadge,
  statusLabel,
  toast,
  typeBadge,
} from '../ui.js';

initLayout('browse');

const root = document.getElementById('itemRoot');
const id = new URLSearchParams(window.location.search).get('id');

function renderItem(item) {
  const user = currentUser();
  const owner = item.owner || {};
  const isOwner = Boolean(user && owner.id && user.id === owner.id);
  const isAdmin = Boolean(user && user.role === 'admin');
  const canManage = isOwner || isAdmin;

  const media = item.imageUrl
    ? `<img src="${esc(item.imageUrl)}" alt="Photo of ${esc(item.title)}" />`
    : `<span aria-hidden="true">${esc(initials(item.title))}</span>`;

  const contact = item.contactInfo
    ? `<li><span class="k">Handover / contact</span><span class="v">${esc(item.contactInfo)}</span></li>`
    : '';

  document.title = `${item.title} | Campus Lost & Found`;

  root.setAttribute('aria-busy', 'false');
  root.innerHTML = `
    <div class="detail-layout">
      <div class="detail-media">${media}</div>

      <div>
        <div class="row mb-2">
          ${typeBadge(item.type)}
          ${statusBadge(item.status)}
          <span class="chip">${esc(item.category)}</span>
        </div>

        <h1 class="detail-title">${esc(item.title)}</h1>
        <p class="text-muted text-sm">Reported ${esc(relativeTime(item.createdAt))} &middot; ${esc(item.views)} view${item.views === 1 ? '' : 's'}</p>

        <p>${esc(item.description)}</p>

        <ul class="detail-list">
          <li><span class="k">Category</span><span class="v">${esc(item.category)}</span></li>
          <li><span class="k">Campus location</span><span class="v">${esc(item.location)}${
            item.locationDetail ? ` &mdash; ${esc(item.locationDetail)}` : ''
          }</span></li>
          <li><span class="k">Date ${item.type === 'lost' ? 'lost' : 'found'}</span><span class="v">${esc(
            formatDate(item.dateLostOrFound)
          )}</span></li>
          <li><span class="k">Status</span><span class="v">${esc(statusLabel(item.status))}</span></li>
          <li><span class="k">Listed on</span><span class="v">${esc(formatDateTime(item.createdAt))}</span></li>
          ${contact}
        </ul>

        <div class="owner-box">
          <span class="avatar" aria-hidden="true">${esc(initials(owner.name))}</span>
          <div>
            <p class="mb-0"><strong>${esc(owner.name || 'Campus member')}</strong></p>
            <p class="mb-0 text-muted text-sm">${esc(owner.department || 'Sai University')}${
              owner.phone ? ` &middot; ${esc(owner.phone)}` : ''
            }</p>
          </div>
        </div>

        <div class="row mt-3">
          ${
            canManage
              ? `<a class="btn" href="/report.html?id=${encodeURIComponent(item.id)}">Edit listing</a>
                 <button class="btn btn-danger" type="button" id="deleteBtn">Delete listing</button>`
              : ''
          }
          <a class="btn btn-ghost" href="/browse.html">Back to listings</a>
        </div>

        ${
          canManage
            ? ''
            : `<p class="text-muted text-sm mt-3">Claiming an item is handled by the portal admin. Contact the person who posted it using the details above.</p>`
        }
      </div>
    </div>`;

  const deleteBtn = document.getElementById('deleteBtn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      const sure = window.confirm(`Delete "${item.title}"? This cannot be undone.`);
      if (!sure) return;
      deleteBtn.disabled = true;
      deleteBtn.textContent = 'Deleting...';
      try {
        await itemsApi.remove(item.id);
        toast('Listing deleted');
        window.location.href = '/dashboard.html';
      } catch (err) {
        if (err.status === 401) return endSession('Your session ended. Please log in again.');
        deleteBtn.disabled = false;
        deleteBtn.textContent = 'Delete listing';
        toast(err.message, 'error');
      }
    });
  }
}

async function boot() {
  if (!id) {
    root.setAttribute('aria-busy', 'false');
    root.innerHTML = emptyState({
      title: 'No item selected',
      message: 'Open a listing from the browse page to see its details.',
      actionHref: '/browse.html',
      actionLabel: 'Browse listings',
    });
    return;
  }

  try {
    const data = await itemsApi.get(id);
    renderItem(data.item);
  } catch (err) {
    root.setAttribute('aria-busy', 'false');
    root.innerHTML = emptyState({
      title: err.status === 404 ? 'Listing not found' : 'Could not load this listing',
      message: err.status === 404 ? 'It may have been deleted by its owner.' : err.message,
      actionHref: '/browse.html',
      actionLabel: 'Browse listings',
    });
  }
}

boot();
