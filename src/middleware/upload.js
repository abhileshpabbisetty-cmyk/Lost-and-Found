'use strict';

const multer = require('multer');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

/**
 * Files are held in memory only: the buffer goes straight into the
 * item_images table via services/images.js. Nothing is written to the
 * container's disk, which matters on Render, where it is wiped on redeploy.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      return cb(ApiError.badRequest('Only JPEG, PNG, WEBP or GIF images are allowed'));
    }
    return cb(null, true);
  },
}).single('image');

/** Runs multer and converts its errors into ApiError instances. */
function handleItemImage(req, res, next) {
  upload(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(ApiError.payloadTooLarge(`Image must be smaller than ${config.maxUploadMb} MB`));
      }
      return next(ApiError.badRequest(err.message));
    }
    return next(err);
  });
}

module.exports = { handleItemImage, ALLOWED_MIME };
