'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config/env');
const userRepository = require('../repositories/userRepository');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { isUuid } = require('../utils/validators');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

/**
 * Verifies the Bearer token, loads the matching user and attaches it to
 * req.user. The user is re-read on every request, so a deleted or deactivated
 * account is rejected immediately, and the token version is compared so that
 * logging out really does invalidate previously issued tokens.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized('No token provided');

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
    throw ApiError.unauthorized(message);
  }

  // A token whose subject is not a UUID cannot belong to a user. Without this
  // check the query would fail with a Postgres cast error and answer 400
  // instead of the 401 the client expects.
  if (!isUuid(payload.sub)) throw ApiError.unauthorized('Invalid token');

  const row = await userRepository.findById(payload.sub);
  if (!row || !row.is_active) throw ApiError.unauthorized('Account no longer exists');

  if (Number(payload.tv || 0) !== Number(row.token_version || 0)) {
    throw ApiError.unauthorized('Session ended, please log in again');
  }

  req.user = userRepository.mapUser(row);
  req.tokenVersion = Number(row.token_version || 0);
  return next();
});

/** Like protect, but lets anonymous requests through (public routes). */
const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) return next();

  try {
    const payload = jwt.verify(token, config.jwt.secret);
    if (!isUuid(payload.sub)) return next();
    const row = await userRepository.findById(payload.sub);
    if (!row || !row.is_active) return next();
    if (Number(payload.tv || 0) !== Number(row.token_version || 0)) return next();
    req.user = userRepository.mapUser(row);
  } catch (_err) {
    // An invalid token on a public route is simply ignored.
  }
  return next();
});

/** Route guard for role-restricted endpoints (used by the admin dashboard). */
function restrictTo(...roles) {
  return function guard(req, _res, next) {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('This action requires elevated privileges'));
    }
    return next();
  };
}

module.exports = { protect, optionalAuth, restrictTo };
