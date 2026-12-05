'use strict';

const config = require('../config/env');
const ApiError = require('../utils/ApiError');

function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

const PG_ERRORS = {
  23505: { status: 409, message: 'That value is already in use' },
  23503: { status: 400, message: 'That record refers to something that does not exist' },
  23514: { status: 400, message: 'A value violates a database rule' },
  '22P02': { status: 400, message: 'Invalid value format' },
  '23502': { status: 400, message: 'A required field is missing' },
};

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

  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body is not valid JSON';
  }

  if (statusCode >= 500) {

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
