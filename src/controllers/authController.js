'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const userRepository = require('../repositories/userRepository');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateRegister, validateLogin } = require('../utils/validators');

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

/**
 * POST /api/auth/register
 * Creates an account and returns a token so the user is signed in immediately.
 * The role is always 'user': admin accounts are created by the seed script, so
 * nobody can register their way into the admin dashboard.
 */
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = validateRegister(req.body || {});

  const existing = await userRepository.findByEmail(email);
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const row = await userRepository.create({ name, email, passwordHash });
  const user = userRepository.mapUser(row);

  res.status(201).json({
    success: true,
    message: 'Account created',
    data: { token: signToken(user), user },
  });
});

/**
 * POST /api/auth/login
 * One generic failure message, so the endpoint cannot be used to discover
 * which email addresses are registered.
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = validateLogin(req.body || {});

  const row = await userRepository.findByEmail(email, { withPassword: true });
  const invalid = ApiError.unauthorized('Invalid email or password');

  if (!row || !row.is_active) throw invalid;

  const matches = await bcrypt.compare(password, row.password_hash);
  if (!matches) throw invalid;

  const user = userRepository.mapUser(row);

  res.json({
    success: true,
    message: 'Logged in',
    data: { token: signToken(user), user },
  });
});

/**
 * POST /api/auth/logout
 * Tokens are stateless, so the client discards its copy. The endpoint exists
 * so the flow is explicit and can grow a token denylist later.
 */
const logout = asyncHandler(async (_req, res) => {
  res.json({ success: true, message: 'Logged out' });
});

/** GET /api/auth/me */
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

/** PATCH /api/auth/me - name, department and phone only. */
const updateMe = asyncHandler(async (req, res) => {
  const updates = {};
  ['name', 'department', 'phone'].forEach((field) => {
    if (typeof req.body[field] === 'string') updates[field] = req.body[field].trim();
  });

  if (Object.keys(updates).length === 0) {
    throw ApiError.badRequest('Nothing to update. Allowed fields: name, department, phone');
  }
  if (updates.name !== undefined && (updates.name.length < 2 || updates.name.length > 60)) {
    throw ApiError.badRequest('Validation failed', { name: 'Name must be between 2 and 60 characters' });
  }

  const row = await userRepository.updateProfile(req.user.id, updates);
  if (!row) throw ApiError.notFound('User not found');

  res.json({ success: true, message: 'Profile updated', data: { user: userRepository.mapUser(row) } });
});

module.exports = { register, login, logout, me, updateMe };
