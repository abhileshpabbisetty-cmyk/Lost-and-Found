'use strict';

const itemRepository = require('../repositories/itemRepository');
const images = require('../services/images');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { assertValid, isUuid } = require('../utils/validators');
const {
  CATEGORIES,
  LOCATIONS,
  LISTING_TYPES,
  ITEM_STATUSES,
  SORT_OPTIONS,
} = require('../constants');

const MAX_PAGE_SIZE = 50;

/** Rejects a malformed id before it ever reaches PostgreSQL. */
function assertItemId(id) {
  if (!isUuid(id)) throw ApiError.badRequest('Invalid item id');
  return id;
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const rawLimit = Number.parseInt(query.limit, 10) || 12;
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, rawLimit));
  return { page, limit };
}

/** Keeps only known filter values, so junk in the query string is ignored. */
function parseFilters(query) {
  const filters = {};
  if (typeof query.q === 'string' && query.q.trim()) filters.q = query.q.trim();
  if (CATEGORIES.includes(query.category)) filters.category = query.category;
  if (LOCATIONS.includes(query.location)) filters.location = query.location;
  if (LISTING_TYPES.includes(query.type)) filters.type = query.type;
  if (ITEM_STATUSES.includes(query.status)) filters.status = query.status;
  // A date range is optional, but if one is supplied it must be a real date.
  // Passing junk straight to Postgres would surface as a 500.
  ['from', 'to'].forEach((field) => {
    if (!query[field]) return;
    const parsed = new Date(query[field]);
    if (Number.isNaN(parsed.getTime())) {
      throw ApiError.badRequest(`Invalid ${field} date, expected YYYY-MM-DD`);
    }
    filters[field] = parsed.toISOString().slice(0, 10);
  });
  return filters;
}

/**
 * GET /api/items
 * Public, paginated listing with keyword search, filters and sorting.
 */
const listItems = asyncHandler(async (req, res) => {
  const filters = parseFilters(req.query);
  const { page, limit } = parsePagination(req.query);
  // hasOwnProperty, not a plain lookup: SORT_OPTIONS['constructor'] would be
  // truthy through the prototype chain and send a function into the SQL.
  const sort = Object.prototype.hasOwnProperty.call(SORT_OPTIONS, req.query.sort)
    ? req.query.sort
    : 'newest';

  const { items, total } = await itemRepository.list({ filters, sort, page, limit });

  res.json({
    success: true,
    data: {
      items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
        hasNext: page * limit < total,
        hasPrev: page > 1,
      },
    },
  });
});

/** GET /api/items/mine - the signed-in user's own listings. */
const listMyItems = asyncHandler(async (req, res) => {
  const items = await itemRepository.listByOwner(req.user.id);
  res.json({ success: true, data: { items, total: items.length } });
});

/** GET /api/items/:id - single listing; counts a view. */
const getItem = asyncHandler(async (req, res) => {
  const id = assertItemId(req.params.id);
  const item = await itemRepository.incrementViews(id);
  if (!item) throw ApiError.notFound('Item not found');
  res.json({ success: true, data: { item } });
});

/**
 * Validates a create/update payload. Works for JSON bodies and multipart
 * form fields (where every value arrives as a string).
 */
function validateItemPayload(body, { partial = false } = {}) {
  const errors = {};
  const payload = {};
  const has = (field) => Object.prototype.hasOwnProperty.call(body, field);

  if (has('title') || !partial) {
    const title = (body.title || '').toString().trim();
    if (title.length < 3) errors.title = 'Item name must be at least 3 characters long';
    else if (title.length > 100) errors.title = 'Item name cannot exceed 100 characters';
    else payload.title = title;
  }

  if (has('description') || !partial) {
    const description = (body.description || '').toString().trim();
    if (description.length < 10) errors.description = 'Description must be at least 10 characters long';
    else if (description.length > 1000) errors.description = 'Description cannot exceed 1000 characters';
    else payload.description = description;
  }

  if (has('category') || !partial) {
    const category = (body.category || '').toString().trim();
    if (!CATEGORIES.includes(category)) errors.category = 'Choose a valid category';
    else payload.category = category;
  }

  if (has('location') || !partial) {
    const location = (body.location || '').toString().trim();
    if (!LOCATIONS.includes(location)) errors.location = 'Choose a valid campus location';
    else payload.location = location;
  }

  if (has('type') || !partial) {
    const type = (body.type || '').toString().trim().toLowerCase();
    if (!LISTING_TYPES.includes(type)) errors.type = 'Listing type must be lost or found';
    else payload.type = type;
  }

  if (has('dateLostOrFound') || !partial) {
    const raw = body.dateLostOrFound;
    const date = raw ? new Date(raw) : null;
    if (!date || Number.isNaN(date.getTime())) {
      errors.dateLostOrFound = 'Enter a valid date';
    } else if (date > new Date()) {
      errors.dateLostOrFound = 'Date cannot be in the future';
    } else {
      // A `date` column wants YYYY-MM-DD, not a timestamp.
      payload.dateLostOrFound = date.toISOString().slice(0, 10);
    }
  }

  if (has('status')) {
    const status = (body.status || '').toString().trim();
    if (!ITEM_STATUSES.includes(status)) errors.status = 'Unknown status';
    else payload.status = status;
  }

  if (has('locationDetail')) {
    const detail = (body.locationDetail || '').toString().trim();
    if (detail.length > 120) errors.locationDetail = 'Location detail cannot exceed 120 characters';
    else payload.locationDetail = detail;
  }

  if (has('contactInfo')) {
    const contact = (body.contactInfo || '').toString().trim();
    if (contact.length > 120) errors.contactInfo = 'Contact info cannot exceed 120 characters';
    else payload.contactInfo = contact;
  }

  assertValid(errors);
  return payload;
}

/** POST /api/items - protected. JSON or multipart/form-data with an image. */
const createItem = asyncHandler(async (req, res) => {
  const payload = validateItemPayload(req.body || {});

  let item = await itemRepository.create(payload, req.user.id);

  // The image row needs the item id, so it is attached straight after the insert.
  if (req.file) {
    const imageUrl = await images.saveForItem(item.id, req.file);
    item = await itemRepository.update(item.id, { imageUrl });
  }

  res.status(201).json({ success: true, message: 'Listing created', data: { item } });
});

/** PATCH /api/items/:id - owner or admin only. */
const updateItem = asyncHandler(async (req, res) => {
  const id = assertItemId(req.params.id);

  const existing = await itemRepository.findById(id);
  if (!existing) throw ApiError.notFound('Item not found');

  const isOwner = existing.owner.id === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only edit your own listings');
  }

  const payload = validateItemPayload(req.body || {}, { partial: true });

  if (Object.keys(payload).length === 0 && !req.file) {
    throw ApiError.badRequest('No valid fields to update');
  }

  let item = await itemRepository.update(id, payload);

  if (req.file) {
    const imageUrl = await images.saveForItem(id, req.file);
    item = await itemRepository.update(id, { imageUrl });
    // Only remove the previous image once the new one is safely stored.
    if (existing.imageUrl) await images.removeByUrl(existing.imageUrl);
  }

  if (!item) throw ApiError.notFound('Item not found');

  res.json({ success: true, message: 'Listing updated', data: { item } });
});

/** DELETE /api/items/:id - owner or admin only. */
const deleteItem = asyncHandler(async (req, res) => {
  const id = assertItemId(req.params.id);

  const existing = await itemRepository.findById(id);
  if (!existing) throw ApiError.notFound('Item not found');

  const isOwner = existing.owner.id === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only delete your own listings');
  }

  // The image row is removed automatically by ON DELETE CASCADE.
  await itemRepository.remove(id);

  res.json({ success: true, message: 'Listing deleted' });
});

module.exports = {
  listItems,
  listMyItems,
  getItem,
  createItem,
  updateItem,
  deleteItem,
};
