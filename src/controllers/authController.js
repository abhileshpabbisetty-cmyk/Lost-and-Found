'use strict';

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const userRepository = require('../repositories/userRepository');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { validateRegister, validateLogin, readString, CONTROL_CHARS_RE } = require('../utils/validators');

const SALT_ROUNDS = 10;
const PHONE_RE = /^[0-9+()\-\s]{6,20}$/;

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, tv: Number(user.token_version || 0) },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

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
    data: { token: signToken(row), user },
  });
});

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
    data: { token: signToken(row), user },
  });
});

const logout = asyncHandler(async (req, res) => {
  await userRepository.bumpTokenVersion(req.user.id);
  res.json({ success: true, message: 'Logged out' });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

const updateMe = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const errors = {};
  const updates = {};

  if (body.name !== undefined) {
    const name = readString(body, 'name', { max: 60, label: 'Name' });
    if (name !== undefined) {
      if (name.length < 2) errors.name = 'Name must be at least 2 characters long';
      else updates.name = name;
    }
  }

  if (body.department !== undefined) {
    const department = readString(body, 'department', { max: 100, label: 'Department' });
    if (department !== undefined) updates.department = department;
  }

  if (body.phone !== undefined) {
    const phone = readString(body, 'phone', { max: 20, label: 'Phone' });
    if (phone !== undefined) {
      if (phone && !PHONE_RE.test(phone)) errors.phone = 'Enter a valid phone number';
      else updates.phone = phone;
    }
  }

  if (Object.keys(errors).length > 0) throw ApiError.badRequest('Validation failed', errors);

  if (Object.keys(updates).length === 0) {
    throw ApiError.badRequest('Nothing to update. Allowed fields: name, department, phone');
  }

  const row = await userRepository.updateProfile(req.user.id, updates);
  if (!row) throw ApiError.notFound('User not found');

  res.json({ success: true, message: 'Profile updated', data: { user: userRepository.mapUser(row) } });
});

module.exports = { register, login, logout, me, updateMe, CONTROL_CHARS_RE };
