'use strict';

/**
 * Admin dashboard endpoints. Every route is behind protect + restrictTo('admin').
 */

const db = require('../config/db');
const itemRepository = require('../repositories/itemRepository');
const claimRepository = require('../repositories/claimRepository');
const userRepository = require('../repositories/userRepository');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { isUuid, readString } = require('../utils/validators');
const { ITEM_STATUSES, CATEGORIES, LOCATIONS } = require('../constants');

const TREND_DAYS = 14;

function dayKey(value) {
  return new Date(value).toISOString().slice(0, 10);
}

/**
 * GET /api/admin/stats
 * Headline numbers plus the breakdowns the dashboard draws.
 */
const getStats = asyncHandler(async (_req, res) => {
  const since = new Date(Date.now() - (TREND_DAYS - 1) * 24 * 60 * 60 * 1000);
  since.setUTCHours(0, 0, 0, 0);

  const [totalsResult, categoryResult, locationResult, claimStatusResult, trendResult, userCount, claimCount] =
    await Promise.all([
      db.query(`select
                  count(*)::int as items,
                  count(case when type = 'lost' then 1 end)::int as lost,
                  count(case when type = 'found' then 1 end)::int as found,
                  count(case when status = 'open' then 1 end)::int as open,
                  count(case when status = 'claimed' then 1 end)::int as claimed,
                  count(case when status = 'returned' then 1 end)::int as returned,
                  count(case when status = 'closed' then 1 end)::int as closed
                from items`),
      db.query('select category, count(*)::int as count from items group by category order by count desc'),
      db.query('select location, count(*)::int as count from items group by location order by count desc'),
      claimRepository.countsByStatus(),
      db.query('select created_at from items where created_at >= $1', [since]),
      userRepository.count(),
      claimRepository.count(),
    ]);

  // Build a continuous series so the chart has no gaps.
  const buckets = new Map();
  for (let i = 0; i < TREND_DAYS; i += 1) {
    const d = new Date(since.getTime() + i * 24 * 60 * 60 * 1000);
    buckets.set(d.toISOString().slice(0, 10), 0);
  }
  trendResult.rows.forEach((row) => {
    const key = dayKey(row.created_at);
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
  });

  const claimsByStatus = { pending: 0, approved: 0, rejected: 0 };
  claimStatusResult.forEach((row) => {
    claimsByStatus[row.status] = row.count;
  });

  res.json({
    success: true,
    data: {
      totals: {
        ...totalsResult.rows[0],
        users: userCount,
        claims: claimCount,
        pendingClaims: claimsByStatus.pending,
      },
      byCategory: categoryResult.rows,
      byLocation: locationResult.rows,
      claimsByStatus: Object.entries(claimsByStatus).map(([status, count]) => ({ status, count })),
      trend: Array.from(buckets, ([date, count]) => ({ date, count })),
      options: { categories: CATEGORIES, locations: LOCATIONS, itemStatuses: ITEM_STATUSES },
    },
  });
});

/** GET /api/admin/items - every listing, with the usual filters. */
const listItems = asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1));
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

  const filters = {};
  if (typeof req.query.q === 'string' && req.query.q.trim()) filters.q = req.query.q.trim().slice(0, 100);
  if (CATEGORIES.includes(req.query.category)) filters.category = req.query.category;
  if (LOCATIONS.includes(req.query.location)) filters.location = req.query.location;
  if (ITEM_STATUSES.includes(req.query.status)) filters.status = req.query.status;
  if (req.query.type === 'lost' || req.query.type === 'found') filters.type = req.query.type;

  const { items, total } = await itemRepository.list({
    filters,
    sort: 'newest',
    page,
    limit,
    includeContact: true,
  });

  res.json({
    success: true,
    data: { items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } },
  });
});

/** PATCH /api/admin/items/:id - change a listing's status. */
const updateItemStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isUuid(id)) throw ApiError.badRequest('Invalid item id');

  const existing = await itemRepository.findById(id);
  if (!existing) throw ApiError.notFound('Item not found');

  const status = readString(req.body || {}, 'status', { required: true, max: 20, label: 'Status' });
  if (!ITEM_STATUSES.includes(status)) {
    throw ApiError.badRequest('Validation failed', {
      status: `Status must be one of: ${ITEM_STATUSES.join(', ')}`,
    });
  }

  const item = await itemRepository.update(id, { status });
  res.json({ success: true, message: 'Listing updated', data: { item } });
});

/** GET /api/admin/claims - every claim, optionally filtered by status. */
const listClaims = asyncHandler(async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : undefined;
  const claims = await claimRepository.listAll({ status });
  res.json({ success: true, data: { claims, total: claims.length } });
});

module.exports = { getStats, listItems, updateItemStatus, listClaims };
