'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function extractToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
}

/**
 * Verifies the Bearer token and attaches the matching user to req.user.
 * Rejects with 401 when the token is missing, invalid or expired.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized('No token provided');

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token';
    throw ApiError.unauthorized(message);
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw ApiError.unauthorized('Account no longer exists');

  req.user = user;
  return next();
});

/**
 * Same as protect, but lets anonymous requests through.
 * Used on endpoints that show extra information to signed-in users
 * (for example "is this listing mine?").
 */
const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, config.jwt.secret);
    const user = await User.findById(payload.sub);
    if (user && user.isActive) req.user = user;
  } catch (_err) {
    // An invalid token on a public route is simply ignored.
  }
  return next();
});

/** Route guard for role-restricted endpoints, e.g. the admin dashboard. */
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
