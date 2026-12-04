'use strict';

const ApiError = require('./ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Removes characters that would change the meaning of a RegExp. */
function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Collects field errors and throws a single 400 with all of them,
 * so the client can show every problem at once.
 */
function assertValid(errors) {
  if (Object.keys(errors).length > 0) {
    throw ApiError.badRequest('Validation failed', errors);
  }
}

function validateRegister(body) {
  const errors = {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2) errors.name = 'Name must be at least 2 characters long';
  if (name.length > 60) errors.name = 'Name cannot exceed 60 characters';
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
  if (password.length < 8) errors.password = 'Password must be at least 8 characters long';
  if (password.length > 72) errors.password = 'Password cannot exceed 72 characters';

  assertValid(errors);
  return { name, email, password };
}

function validateLogin(body) {
  const errors = {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
  if (!password) errors.password = 'Password is required';

  assertValid(errors);
  return { email, password };
}

module.exports = {
  EMAIL_RE,
  escapeRegex,
  isPlainObject,
  assertValid,
  validateRegister,
  validateLogin,
};
