/** Browse page: filters, keyword search, sorting and pagination. */

import { itemsApi, metaApi } from '../api.js';
import { initLayout } from '../auth.js';
import { emptyState, esc, fillSelect, getQuery, itemCard, skeletonCards, toast } from '../ui.js';

initLayout('browse');

const form = document.getElementById('filterForm');
const grid = document.getElementById('resultsGrid');
const countEl = document.getElementById('resultCount');
const paginationEl = document.getElementById('pagination');
const chipsEl = document.getElementById('activeFilters');

const FIELDS = ['q', 'type', 'category', 'location', 'status', 'sort'];
const DEFAULTS = { q: '', type: '', category: '', location: '', status: '', sort: 'newest', page: '1' };
const LABELS = {
  q: 'Search',
  type: 'Type',
  category: 'Category',
  location: 'Location',
  status: 'Status',
  sort: 'Sort',
};

const state = { ...DEFAULTS, ...getQuery() };
if (!state.sort) state.sort = 'newest';

// Guards against an older, slower response painting over a newer one.
let requestId = 0;

/** Reads the current filter form into the state object. */
function readForm() {
  const data = new FormData(form);
  FIELDS.forEach((field) => {
    state[field] = (data.get(field) || '').toString().trim();
  });
  state.page = '1';
}

/** Pushes the current state into the address bar so results can be shared. */
function syncUrl() {
  const params = new URLSearchParams();
  Object.entries(state).forEach(([key, value]) => {
    if (value && value !== DEFAULTS[key]) params.set(key, value);
  });
  const qs = params.toString();
  window.history.replaceState({}, '', qs ? `/browse.html?${qs}` : '/browse.html');
}

function applyStateToForm() {
  FIELDS.forEach((field) => {
    const input = form.elements[field];
    if (input) input.value = state[field] || '';
  });
}

function renderChips() {
  const active = FIELDS.filter((field) => state[field] && state[field] !== DEFAULTS[field]);
  chipsEl.innerHTML = active
    .map(
      (field) => `
      <button class="chip" type="button" data-clear="${esc(field)}" aria-label="Remove ${esc(LABELS[field])} filter">
        ${esc(LABELS[field])}: ${esc(state[field])} &times;
      </button>`
    )
    .join('');

  chipsEl.querySelectorAll('[data-clear]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state[btn.dataset.clear] = DEFAULTS[btn.dataset.clear];
      state.page = '1';
      applyStateToForm();
      load();
    });
  });
}

function renderPagination(pagination) {
  const { page, pages } = pagination;
  if (pages <= 1) {
    paginationEl.innerHTML = '';
    return;
  }

  const windowSize = 5;
  let start = Math.max(1, page - Math.floor(windowSize / 2));
  const end = Math.min(pages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);

  const buttons = [
    `<button type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">&larr; Prev</button>`,
  ];

  for (let i = start; i <= end; i += 1) {
    buttons.push(
      `<button type="button" data-page="${i}" ${i === page ? 'aria-current="page"' : ''}>${i}</button>`
    );
  }

  buttons.push(
    `<button type="button" data-page="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">Next &rarr;</button>`
  );

  paginationEl.innerHTML = buttons.join('');
  paginationEl.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.page);
      if (!target || target < 1 || target > pages) return;
      state.page = String(target);
      load();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

async function load() {
  const current = (requestId += 1);
  grid.setAttribute('aria-busy', 'true');
  grid.innerHTML = skeletonCards(6);
  countEl.textContent = 'Loading listings...';
  renderChips();
  syncUrl();

  try {
    const data = await itemsApi.list({ ...state, limit: 12 });
    if (current !== requestId) return; // a newer request already won
    grid.setAttribute('aria-busy', 'false');

    const { total, page } = data.pagination;
    countEl.textContent =
      total === 0
        ? 'No listings matched your filters'
        : `Showing ${(page - 1) * 12 + 1}–${Math.min(page * 12, total)} of ${total} listing${total === 1 ? '' : 's'}`;

    if (data.items.length === 0) {
      grid.innerHTML = emptyState({
        title: 'Nothing here yet',
        message: 'Try a different keyword, widen the filters, or report the item yourself.',
        actionHref: '/report.html',
        actionLabel: 'Report an item',
      });
    } else {
      grid.innerHTML = data.items.map(itemCard).join('');
    }

    renderPagination(data.pagination);
  } catch (err) {
    if (current !== requestId) return;
    grid.setAttribute('aria-busy', 'false');
    countEl.textContent = 'Could not load listings';
    grid.innerHTML = emptyState({ title: 'Something went wrong', message: err.message });
    toast(err.message, 'error');
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  readForm();
  load();
});

document.getElementById('resetFilters').addEventListener('click', () => {
  // The reset event fires before the inputs are cleared, so defer a tick.
  setTimeout(() => {
    readForm();
    load();
  }, 0);
});

// Back/forward should re-read the filters from the URL rather than showing
// whatever was rendered before.
window.addEventListener('popstate', () => {
  const params = getQuery();
  Object.keys(DEFAULTS).forEach((key) => {
    state[key] = params[key] || DEFAULTS[key];
  });
  if (!state.sort) state.sort = 'newest';
  applyStateToForm();
  load();
});

async function boot() {
  applyStateToForm();
  try {
    const options = await metaApi.options();
    fillSelect(document.getElementById('fCategory'), options.categories, state.category);
    fillSelect(document.getElementById('fLocation'), options.locations, state.location);
  } catch (_err) {
    // Filters still work with the values already in the URL.
  }
  await load();
}

boot();
