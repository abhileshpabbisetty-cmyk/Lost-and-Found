'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateRegister, validateLogin } = require('../utils/validators');

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

/**
 * POST /api/auth/register
 * Creates an account and returns a token so the user is logged in immediately.
 * The role is always 'user': admin accounts are only created by the seed script,
 * so nobody can register their way into the admin dashboard.
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = validateRegister(req.body || {});

  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const user = await User.create({ name, email, password });
  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: 'Account created',
    data: { token, user: user.toPublicJSON() },
  });
});

/**
 * POST /api/auth/login
 * Always answers with the same message on failure so the endpoint cannot be
 * used to discover which email addresses are registered.
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = validateLogin(req.body || {});

  const user = await User.findOne({ email }).select('+password');
  const invalid = ApiError.unauthorized('Invalid email or password');
  if (!user || !user.isActive) throw invalid;

  const matches = await user.comparePassword(password);
  if (!matches) throw invalid;

  res.json({
    success: true,
    message: 'Logged in',
    data: { token: signToken(user), user: user.toPublicJSON() },
  });
});

/**
 * POST /api/auth/logout
 * Tokens are stateless, so logout is handled by the client discarding the
 * token. The endpoint exists so the flow is explicit and can be extended
 * with a token blacklist later.
 */
const logout = asyncHandler(async (_req, res) => {
  res.json({ success: true, message: 'Logged out' });
});

/** GET /api/auth/me - returns the signed-in user's profile. */
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user.toPublicJSON() } });
});

/** PATCH /api/auth/me - lets a user update their own profile fields. */
const updateMe = asyncHandler(async (req, res) => {
  const allowed = ['name', 'department', 'phone'];
  const updates = {};
  for (const key of allowed) {
    if (typeof req.body[key] === 'string') updates[key] = req.body[key].trim();
  }
  if (Object.keys(updates).length === 0) {
    throw ApiError.badRequest('Nothing to update. Allowed fields: name, department, phone');
  }
  Object.assign(req.user, updates);
  await req.user.save();
  res.json({ success: true, message: 'Profile updated', data: { user: req.user.toPublicJSON() } });
});

module.exports = { register, login, logout, me, updateMe };
