'use strict';

const imageRepository = require('../repositories/imageRepository');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { isUuid } = require('../utils/validators');

/**
 * GET /api/images/:id
 * Streams the stored photo back with its original content type. Public,
 * because item photos are shown on public listing pages.
 */
const getImage = asyncHandler(async (req, res) => {
  if (!isUuid(req.params.id)) throw ApiError.badRequest('Invalid image id');

  const row = await imageRepository.findById(req.params.id);
  if (!row) throw ApiError.notFound('Image not found');

  res.set({
    'Content-Type': row.mime_type,
    'Content-Length': String(row.data.length),
    // The id never changes, so the bytes behind it never change either.
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  res.send(row.data);
});

module.exports = { getImage };
