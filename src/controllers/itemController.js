'use strict';

const fs = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');
const Item = require('../models/Item');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { escapeRegex, assertValid } = require('../utils/validators');
const {
  CATEGORIES,
  LOCATIONS,
  LISTING_TYPES,
  ITEM_STATUSES,
  SORT_OPTIONS,
} = require('../models/constants');

const MAX_PAGE_SIZE = 50;
const OWNER_FIELDS = 'name email department phone role';

/**
 * Builds the Mongo filter object from query-string parameters.
 * Exported so the admin dashboard (Phase 2) can reuse the same logic.
 */
function buildFilter(query) {
  const filter = {};

  const keyword = (query.q || '').toString().trim();
  if (keyword) {
    const rx = new RegExp(escapeRegex(keyword), 'i');
    filter.$or = [{ title: rx }, { description: rx }, { locationDetail: rx }];
  }

  if (query.category && CATEGORIES.includes(query.category)) filter.category = query.category;
  if (query.location && LOCATIONS.includes(query.location)) filter.location = query.location;
  if (query.type && LISTING_TYPES.includes(query.type)) filter.type = query.type;
  if (query.status && ITEM_STATUSES.includes(query.status)) filter.status = query.status;

  // Optional date range, useful for "last 7 days" style links.
  if (query.from || query.to) {
    filter.dateLostOrFound = {};
    if (query.from) filter.dateLostOrFound.$gte = new Date(query.from);
    if (query.to) filter.dateLostOrFound.$lte = new Date(query.to);
  }

  return filter;
}

function parsePagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const rawLimit = Number.parseInt(query.limit, 10) || 12;
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, rawLimit));
  return { page, limit, skip: (page - 1) * limit };
}

/**
 * GET /api/items
 * Public, paginated listing with keyword search, filters and sorting.
 */
const listItems = asyncHandler(async (req, res) => {
  const filter = buildFilter(req.query);
  const { page, limit, skip } = parsePagination(req.query);
  const sort = SORT_OPTIONS[req.query.sort] || SORT_OPTIONS.newest;

  const [items, total] = await Promise.all([
    Item.find(filter).sort(sort).skip(skip).limit(limit).populate('owner', OWNER_FIELDS),
    Item.countDocuments(filter),
  ]);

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
  const items = await Item.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, data: { items, total: items.length } });
});

/** GET /api/items/:id - single listing; counts a view for everyone but the owner. */
const getItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid item id');

  const item = await Item.findByIdAndUpdate(id, { $inc: { views: 1 } }, { new: true }).populate(
    'owner',
    OWNER_FIELDS
  );
  if (!item) throw ApiError.notFound('Item not found');

  res.json({ success: true, data: { item } });
});

/**
 * Validates the payload of a create/update request.
 * Works for both JSON bodies and multipart form fields (which are all strings).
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
    if (!date || Number.isNaN(date.getTime())) errors.dateLostOrFound = 'Enter a valid date';
    else if (date > new Date()) errors.dateLostOrFound = 'Date cannot be in the future';
    else payload.dateLostOrFound = date;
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

/** POST /api/items - protected. Accepts JSON or multipart/form-data with an image. */
const createItem = asyncHandler(async (req, res) => {
  const payload = validateItemPayload(req.body || {});
  if (req.file) payload.imageUrl = `/uploads/${req.file.filename}`;

  const item = await Item.create({ ...payload, owner: req.user._id });
  await item.populate('owner', OWNER_FIELDS);

  res.status(201).json({ success: true, message: 'Listing created', data: { item } });
});

/** PATCH /api/items/:id - owner or admin only. */
const updateItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid item id');

  const item = await Item.findById(id);
  if (!item) throw ApiError.notFound('Item not found');

  const isOwner = item.owner.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only edit your own listings');
  }

  const payload = validateItemPayload(req.body || {}, { partial: true });
  if (Object.keys(payload).length === 0 && !req.file) {
    throw ApiError.badRequest('No valid fields to update');
  }

  if (req.file) payload.imageUrl = `/uploads/${req.file.filename}`;
  Object.assign(item, payload);
  await item.save();
  await item.populate('owner', OWNER_FIELDS);

  res.json({ success: true, message: 'Listing updated', data: { item } });
});

/** DELETE /api/items/:id - owner or admin only; removes the image file too. */
const deleteItem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw ApiError.badRequest('Invalid item id');

  const item = await Item.findById(id);
  if (!item) throw ApiError.notFound('Item not found');

  const isOwner = item.owner.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    throw ApiError.forbidden('You can only delete your own listings');
  }

  if (item.imageUrl && item.imageUrl.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, '..', '..', 'public', item.imageUrl);
    // Best effort: a missing file must not block the delete.
    await fs.unlink(filePath).catch(() => {});
  }

  await item.deleteOne();
  res.json({ success: true, message: 'Listing deleted' });
});

module.exports = {
  listItems,
  listMyItems,
  getItem,
  createItem,
  updateItem,
  deleteItem,
  buildFilter,
};
