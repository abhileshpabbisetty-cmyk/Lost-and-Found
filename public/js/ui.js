/**
 * Shared presentation helpers: escaping, dates, badges, cards, toasts and
 * form error handling. No page-specific logic lives here.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Escapes text so it can be safely interpolated into innerHTML. */
export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${formatDate(value)}, ${hh}:${mm}`;
}

export function relativeTime(value) {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.round(days / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
}

export function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

const TYPE_LABEL = { lost: 'Lost', found: 'Found' };
const STATUS_LABEL = {
  open: 'Open',
  claimed: 'Claimed',
  returned: 'Returned',
  closed: 'Closed',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function typeBadge(type) {
  const key = String(type || '').toLowerCase();
  return `<span class="badge badge-${esc(key)}">${esc(TYPE_LABEL[key] || key)}</span>`;
}

/** Human-readable label for a status, e.g. "open" -> "Open". */
export function statusLabel(status) {
  const key = String(status || '').toLowerCase();
  return STATUS_LABEL[key] || key;
}

export function statusBadge(status) {
  const key = String(status || '').toLowerCase();
  return `<span class="badge badge-${esc(key)}">${esc(STATUS_LABEL[key] || key)}</span>`;
}

/** One card in a listing grid. */
export function itemCard(item) {
  const title = esc(item.title);
  const thumb = item.imageUrl
    ? `<img src="${esc(item.imageUrl)}" alt="Photo of ${title}" loading="lazy" />`
    : `<span class="thumb-initial" aria-hidden="true">${esc(initials(item.title))}</span>`;

  return `
    <a class="item-card" href="/item.html?id=${encodeURIComponent(item.id)}">
      <div class="item-thumb">
        ${thumb}
        ${typeBadge(item.type)}
      </div>
      <div class="item-body">
        <h3 class="item-title">${title}</h3>
        <p class="item-desc">${esc(item.description)}</p>
        <div class="item-meta">
          <span>${esc(item.category)}</span>
          <span>${esc(item.location)}</span>
          <span>${esc(relativeTime(item.createdAt))}</span>
        </div>
      </div>
    </a>`;
}

export function skeletonCards(count = 6) {
  return Array.from({ length: count }, () => '<div class="skeleton"></div>').join('');
}

export function emptyState({ title, message, actionHref, actionLabel }) {
  return `
    <div class="empty">
      <h3>${esc(title)}</h3>
      <p>${esc(message)}</p>
      ${actionHref ? `<a class="btn" href="${esc(actionHref)}">${esc(actionLabel)}</a>` : ''}
    </div>`;
}

export function toast(message, type = 'success') {
  const host = document.getElementById('toastHost');
  if (!host) return;

  const el = document.createElement('div');
  el.className = `toast${type === 'error' ? ' is-error' : ''}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  host.appendChild(el);

  // Each toast owns its timer: a shared one meant every toast after the first
  // stayed on screen forever.
  setTimeout(() => el.remove(), 4000);

  // Never stack more than three.
  while (host.children.length > 3) host.firstElementChild.remove();
}

/** Shows a message in a page-level alert box. */
export function showAlert(el, message) {
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
}

export function hideAlert(el) {
  if (!el) return;
  el.hidden = true;
  el.textContent = '';
}

/** Clears every inline field error inside a form. */
export function clearErrors(form) {
  form.querySelectorAll('.error').forEach((node) => {
    node.textContent = '';
  });
  form.querySelectorAll('[aria-invalid="true"]').forEach((node) => {
    node.removeAttribute('aria-invalid');
  });
}

/** Puts a message under a specific field, keyed by its name. */
export function setFieldError(form, field, message) {
  // CSS.escape: the key comes from the server and must not be able to break
  // out of the selector.
  const safe = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(field) : field;

  const holder = form.querySelector(`#error-${safe}`);
  if (holder) holder.textContent = message;

  const input = form.querySelector(`[name="${safe}"]`);
  if (!input) return;

  input.setAttribute('aria-invalid', 'true');
  // Associate the message with the input so screen readers announce it.
  if (holder) {
    if (!holder.id) holder.id = `error-${field}`;
    const describedBy = new Set((input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
    describedBy.add(holder.id);
    input.setAttribute('aria-describedby', Array.from(describedBy).join(' '));
  }
}

/** Maps a validation-error object from the API onto the form fields. */
export function applyApiErrors(form, details) {
  if (!details || typeof details !== 'object') return false;
  let applied = false;
  Object.entries(details).forEach(([field, message]) => {
    setFieldError(form, field, Array.isArray(message) ? message.join(' ') : message);
    applied = true;
  });
  return applied;
}

export function debounce(fn, wait = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/** Reads the query string as a plain object. */
export function getQuery() {
  return Object.fromEntries(new URLSearchParams(window.location.search).entries());
}

/** Fills a <select> with options, keeping the first "all" entry. */
export function fillSelect(select, values, selected) {
  if (!select) return;
  const first = select.querySelector('option');
  select.innerHTML = '';
  if (first) select.appendChild(first);
  values.forEach((value) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    if (value === selected) option.selected = true;
    select.appendChild(option);
  });
}
