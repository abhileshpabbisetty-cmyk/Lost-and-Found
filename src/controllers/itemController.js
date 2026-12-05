'use strict';

const db = require('../config/db');
const itemRepository = require('../repositories/itemRepository');
const images = require('../services/images');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { assertValid, isUuid, isIsoDate, todayInTimeZone, readString, CONTROL_CHARS_RE } = require('../utils/validators');
const config = require('../config/env');
const {
  CATEGORIES,
  LOCATIONS,
  LISTING_TYPES,
  ITEM_STATUSES,
  SORT_OPTIONS,
} = require('../constants');

const MAX_PAGE_SIZE = 50;
const MAX_PAGE = 1000;

/** Rejects a malformed id before it ever reaches PostgreSQL. */
function assertItemId(id) {
  if (!isUuid(id)) throw ApiError.badRequest('Invalid item id');
  return id;
}

function parsePagination(query) {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);
  const page = Number.isFinite(rawPage) ? Math.min(Math.max(1, rawPage), MAX_PAGE) : 1;
  const limit = Number.isFinite(rawLimit) ? Math.min(MAX_PAGE_SIZE, Math.max(1, rawLimit)) : 12;
  return { page, limit };
}

/** Keeps only known filter values, so junk in the query string is ignored. */
function parseFilters(query) {
  const filters = {};
  if (typeof query.q === 'string' && query.q.trim()) {
    const q = query.q.trim().slice(0, 100);
    if (CONTROL_CHARS_RE.test(q)) throw ApiError.badRequest('Search text contains invalid characters');
    filters.q = q;
  }
  if (CATEGORIES.includes(query.category)) filters.category = query.category;
  if (LOCATIONS.includes(query.location)) filters.location = query.location;
  if (LISTING_TYPES.includes(query.type)) filters.type = query.type;
  if (ITEM_STATUSES.includes(query.status)) filters.status = query.status;

  // A date range is optional, but if one is supplied it must be a real date.
  ['from', 'to'].forEach((field) => {
    if (!query[field]) return;
    if (!isIsoDate(query[field])) {
      throw ApiError.badRequest(`Invalid ${field} date, expected YYYY-MM-DD`);
    }
    filters[field] = query[field];
  });

  return filters;
}

/** GET /api/items - public, paginated, searchable. */
const listItems = asyncHandler(async (req, res) => {
  const filters = parseFilters(req.query);
  const { page, limit } = parsePagination(req.query);
  const sort = Object.prototype.hasOwnProperty.call(SORT_OPTIONS, req.query.sort)
    ? req.query.sort
    : 'newest';

  const { items, total } = await itemRepository.list({
    filters,
    sort,
    page,
    limit,
    includeContact: Boolean(req.user),
  });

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
  const { page, limit } = parsePagination(req.query);
  const offset = (page - 1) * limit;

  const [items, total] = await Promise.all([
    itemRepository.listByOwner(req.user.id, { limit, offset }),
    itemRepository.countByOwner(req.user.id),
  ]);

  res.json({
    success: true,
    data: {
      items,
      total,
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    },
  });
});

/**
 * GET /api/items/:id
 * Counts a view, except when the owner is looking at their own listing.
 */
const getItem = asyncHandler(async (req, res) => {
  const id = assertItemId(req.params.id);
  const includeContact = Boolean(req.user);

  let item = await itemRepository.viewAndFind(id, {
    includeContact,
    excludeOwner: req.user ? req.user.id : null,
  });

  // The owner's own view is excluded above, so fall back to a plain read.
  if (!item) item = await itemRepository.findById(id, { includeContact });
  if (!item) throw ApiError.notFound('Item not found');

  res.json({ success: true, data: { item } });
});

/**
 * Validates a create/update payload. Non-string values are rejected rather
 * than coerced, so an object or a number can never become a stored title.
 */
function validateItemPayload(body, { partial = false } = {}) {
  const errors = {};
  const payload = {};
  const has = (field) => Object.prototype.hasOwnProperty.call(body, field);
  const optional = (field) => has(field) || !partial;

  try {
    if (optional('title')) {
      const title = readString(body, 'title', { required: !partial, max: 100, label: 'Item name' });
      if (title !== undefined) {
        if (title.length < 3) errors.title = 'Item name must be at least 3 characters long';
        else payload.title = title;
      }
    }
    if (optional('description')) {
      const description = readString(body, 'description', { required: !partial, max: 1000, label: 'Description' });
      if (description !== undefined) {
        if (description.length < 10) errors.description = 'Description must be at least 10 characters long';
        else payload.description = description;
      }
    }
    if (optional('category')) {
      const category = readString(body, 'category', { required: !partial, max: 60, label: 'Category' });
      if (category !== undefined) {
        if (!CATEGORIES.includes(category)) errors.category = 'Choose a valid category';
        else payload.category = category;
      }
    }
    if (optional('location')) {
      const location = readString(body, 'location', { required: !partial, max: 60, label: 'Location' });
      if (location !== undefined) {
        if (!LOCATIONS.includes(location)) errors.location = 'Choose a valid campus location';
        else payload.location = location;
      }
    }
    if (optional('type')) {
      const type = readString(body, 'type', { required: !partial, max: 10, label: 'Listing type' });
      if (type !== undefined) {
        if (!LISTING_TYPES.includes(type.toLowerCase())) errors.type = 'Listing type must be lost or found';
        else payload.type = type.toLowerCase();
      }
    }
    if (optional('dateLostOrFound')) {
      const raw = body.dateLostOrFound;
      if (typeof raw !== 'string' || !isIsoDate(raw)) {
        errors.dateLostOrFound = 'Enter the date as YYYY-MM-DD';
      } else if (raw > todayInTimeZone(config.timeZone)) {
        // Compared as strings in the user's timezone: a UTC comparison would
        // reject today's date for the first 5h30m of every IST day.
        errors.dateLostOrFound = 'Date cannot be in the future';
      } else {
        payload.dateLostOrFound = raw;
      }
    }
    if (has('status')) {
      const status = readString(body, 'status', { max: 20, label: 'Status' });
      if (status !== undefined) {
        if (!ITEM_STATUSES.includes(status)) errors.status = 'Unknown status';
        else payload.status = status;
      }
    }
    if (has('locationDetail')) {
      const detail = readString(body, 'locationDetail', { max: 120, label: 'Location detail' });
      if (detail !== undefined) payload.locationDetail = detail;
    }
    if (has('contactInfo')) {
      const contact = readString(body, 'contactInfo', { max: 120, label: 'Contact info' });
      if (contact !== undefined) payload.contactInfo = contact;
    }
  } catch (err) {
    // readString throws a 400 with its own field error; merge it and continue.
    if (err.details && typeof err.details === 'object') Object.assign(errors, err.details);
    else throw err;
  }

  assertValid(errors);
  return payload;
}

/** POST /api/items - protected. JSON or multipart/form-data with an image. */
const createItem = asyncHandler(async (req, res) => {
  const payload = validateItemPayload(req.body || {});

  if (req.file && req.file.size === 0) {
    throw ApiError.badRequest('The uploaded image is empty');
  }

  // One transaction: either the listing and its photo both exist, or neither
  // does. Without this a failed upload left a phantom listing behind.
  const item = await db.withTransaction(async (tx) => {
    const created = await itemRepository.create(payload, req.user.id, tx);
    if (!req.file) return created;
    const imageUrl = await images.saveForItem(created.id, req.file, tx);
    return itemRepository.update(created.id, { imageUrl }, tx);
  });

  res.status(201).json({ success: true, message: 'Listing created', data: { item } });
});

/** PATCH /api/items/:id - owner or admin only. */
const updateItem = asyncHandler(async (req, res) => {
  const id = assertItemId(req.params.id);

  const existing = await itemRepository.findById(id, { includeContact: true });
  if (!existing) throw ApiError.notFound('Item not found');

  const isOwner = existing.owner.id === req.user.id;
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only edit your own listings');
  }

  const payload = validateItemPayload(req.body || {}, { partial: true });

  if (Object.keys(payload).length === 0 && !req.file) {
    throw ApiError.badRequest('No valid fields to update');
  }
  if (req.file && req.file.size === 0) {
    throw ApiError.badRequest('The uploaded image is empty');
  }

  const item = await db.withTransaction(async (tx) => {
    let updated = await itemRepository.update(id, payload, tx);
    if (req.file) {
      const imageUrl = await images.saveForItem(id, req.file, tx);
      updated = await itemRepository.update(id, { imageUrl }, tx);
      if (existing.imageUrl) await images.removeByUrl(existing.imageUrl, tx);
    }
    return updated;
  });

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
  validateItemPayload,
  parseFilters,
  parsePagination,
};
