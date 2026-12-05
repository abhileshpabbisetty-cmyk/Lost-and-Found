/** Item detail page: full listing, owner card and owner/admin actions. */

import { claimsApi, itemsApi } from '../api.js';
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

  // A found item can be claimed by anyone except the person who posted it.
  const canClaim =
    Boolean(user) &&
    item.type === 'found' &&
    owner.id !== user.id &&
    (item.status === 'open' || item.status === 'claimed');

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
          canClaim
            ? `<section class="claim-panel" aria-labelledby="claim-title">
                 <h2 id="claim-title" class="claim-title">Is this yours?</h2>
                 <p class="text-muted text-sm">Tell the person who found it something only the owner would know. They review the claim and arrange the handover.</p>
                 <div class="alert alert-error" id="claimError" role="alert" hidden></div>
                 <div class="alert alert-success" id="claimSuccess" role="status" hidden></div>
                 <form class="form" id="claimForm" novalidate>
                   <div class="field">
                     <label for="claimMessage">Why is this item yours?</label>
                     <textarea class="textarea" id="claimMessage" name="message" required minlength="10" maxlength="500"
                       placeholder="Describe the item, where you lost it, and anything that identifies it as yours."></textarea>
                     <p class="error" id="error-message"></p>
                   </div>
                   <div class="field">
                     <label for="claimProof">Proof (optional)</label>
                     <input class="input" id="claimProof" name="proof" maxlength="300" placeholder="e.g. a photo, a receipt, an engraving" />
                     <p class="error" id="error-proof"></p>
                   </div>
                   <div class="form-actions">
                     <button class="btn" type="submit" id="claimSubmit">Submit claim</button>
                   </div>
                 </form>
               </section>`
            : ''
        }

        ${
          !user && item.type === 'found'
            ? '<p class="text-muted text-sm mt-3"><a href="/login.html?next=' +
              encodeURIComponent('/item.html?id=' + item.id) +
              '">Log in</a> to claim this item.</p>'
            : ''
        }
      </div>
    </div>`;

  wireClaimForm(item);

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

function wireClaimForm(item) {
  const form = document.getElementById('claimForm');
  if (!form) return;

  const errorBox = document.getElementById('claimError');
  const successBox = document.getElementById('claimSuccess');
  const submit = document.getElementById('claimSubmit');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    successBox.hidden = true;

    const message = form.elements.message.value.trim();
    const proof = form.elements.proof.value.trim();

    if (message.length < 10) {
      document.getElementById('error-message').textContent = 'Please write at least 10 characters';
      form.elements.message.focus();
      return;
    }
    document.getElementById('error-message').textContent = '';

    submit.disabled = true;
    submit.textContent = 'Submitting...';

    try {
      await claimsApi.create(item.id, { message, proof });
      form.hidden = true;
      successBox.textContent = 'Claim submitted. The person who posted this item will review it.';
      successBox.hidden = false;
      toast('Claim submitted');
    } catch (err) {
      if (err.status === 401) return endSession('Your session ended. Please log in again.');
      submit.disabled = false;
      submit.textContent = 'Submit claim';
      errorBox.textContent = err.message;
      errorBox.hidden = false;
    }
  });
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
