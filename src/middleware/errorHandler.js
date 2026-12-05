'use strict';

const config = require('../config/env');
const ApiError = require('../utils/ApiError');

/** Anything that fell through the routers is a 404. */
function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// PostgreSQL error codes we can translate into a helpful message.
const PG_ERRORS = {
  23505: { status: 409, message: 'That value is already in use' }, // unique_violation
  23503: { status: 400, message: 'That record refers to something that does not exist' }, // fk_violation
  23514: { status: 400, message: 'A value violates a database rule' }, // check_violation
  '22P02': { status: 400, message: 'Invalid value format' }, // invalid_text_representation
  '23502': { status: 400, message: 'A required field is missing' }, // not_null_violation
};

/**
 * Single place where every error becomes a JSON response. Known error types
 * are translated; anything else is logged and reported generically so
 * internals never leak in production.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let details = err.details;

  if (err.code && PG_ERRORS[err.code]) {
    const mapped = PG_ERRORS[err.code];
    statusCode = mapped.status;
    message = mapped.message;
    if (err.detail && !config.isProduction) details = { database: err.detail };
  }

  // Malformed JSON body
  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body is not valid JSON';
  }

  if (statusCode >= 500) {
    // eslint-disable-next-line no-console
    console.error('[error]', err);
  }

  const body = {
    success: false,
    message: statusCode >= 500 && config.isProduction ? 'Internal server error' : message,
  };
  if (details) body.errors = details;
  if (!config.isProduction && statusCode >= 500) body.stack = err.stack;

  res.status(statusCode).json(body);
}

module.exports = { notFound, errorHandler };
