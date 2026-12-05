/** Home page: hero search, live statistics and the six newest listings. */

import { itemsApi, metaApi } from '../api.js';
import { initLayout } from '../auth.js';
import { emptyState, fillSelect, itemCard, skeletonCards, toast } from '../ui.js';

initLayout('home');

const recentGrid = document.getElementById('recentGrid');

function setStat(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = Number.isFinite(value) ? String(value) : '—';
}

async function loadCategories() {
  try {
    const options = await metaApi.options();
    fillSelect(document.getElementById('heroCategory'), options.categories);
  } catch (_err) {
    // The dropdown simply stays on "All categories".
  }
}

async function loadStats() {
  const [all, lost, found, returned] = await Promise.all([
    itemsApi.list({ limit: 1 }),
    itemsApi.list({ limit: 1, type: 'lost' }),
    itemsApi.list({ limit: 1, type: 'found' }),
    itemsApi.list({ limit: 1, status: 'returned' }),
  ]);
  setStat('statTotal', all.pagination.total);
  setStat('statLost', lost.pagination.total);
  setStat('statFound', found.pagination.total);
  setStat('statReturned', returned.pagination.total);
}

async function loadRecent() {
  recentGrid.innerHTML = skeletonCards(6);
  try {
    const data = await itemsApi.list({ limit: 6, sort: 'newest' });
    recentGrid.setAttribute('aria-busy', 'false');
    if (data.items.length === 0) {
      recentGrid.innerHTML = emptyState({
        title: 'No listings yet',
        message: 'Be the first to report a lost or found item on campus.',
        actionHref: '/report.html',
        actionLabel: 'Report an item',
      });
      return;
    }
    recentGrid.innerHTML = data.items.map(itemCard).join('');
  } catch (err) {
    recentGrid.setAttribute('aria-busy', 'false');
    recentGrid.innerHTML = emptyState({
      title: 'Could not load listings',
      message: err.message,
    });
    toast(err.message, 'error');
  }
}

// Build the browse URL here instead of disabling the keyword input: a disabled
// input stays disabled when the user comes back with the Back button.
document.getElementById('heroSearch')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const params = new URLSearchParams();
  const keyword = form.querySelector('#heroKeyword').value.trim();
  const category = form.querySelector('#heroCategory').value;
  const type = form.querySelector('#heroType').value;

  if (keyword) params.set('q', keyword);
  if (category) params.set('category', category);
  if (type) params.set('type', type);

  const qs = params.toString();
  window.location.href = qs ? `/browse.html?${qs}` : '/browse.html';
});

loadCategories();
loadRecent();
loadStats().catch(() => {
  ['statTotal', 'statLost', 'statFound', 'statReturned'].forEach((id) => setStat(id, NaN));
});
