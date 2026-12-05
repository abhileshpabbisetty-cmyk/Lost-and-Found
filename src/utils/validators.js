'use strict';

const ApiError = require('./ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;

  return date.toISOString().slice(0, 10) === value;
}

function todayInTimeZone(timeZone = 'Asia/Kolkata') {

  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function readString(body, field, { required = false, max = 500, label = field } = {}) {
  const raw = body[field];
  if (raw === undefined || raw === null || raw === '') {
    if (required) throw ApiError.badRequest('Validation failed', { [field]: `${label} is required` });
    return undefined;
  }
  if (typeof raw !== 'string') {
    throw ApiError.badRequest('Validation failed', { [field]: `${label} must be text` });
  }
  const value = raw.trim();
  if (CONTROL_CHARS_RE.test(value)) {
    throw ApiError.badRequest('Validation failed', { [field]: `${label} contains invalid characters` });
  }
  if (value.length > max) {
    throw ApiError.badRequest('Validation failed', { [field]: `${label} cannot exceed ${max} characters` });
  }
  return value;
}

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
  if (CONTROL_CHARS_RE.test(name)) errors.name = 'Name contains invalid characters';
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email address';
  if (password.length < 8) errors.password = 'Password must be at least 8 characters long';

  if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.password = 'Password cannot exceed 72 bytes';
  }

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
  UUID_RE,
  DATE_RE,
  CONTROL_CHARS_RE,
  isUuid,
  isIsoDate,
  todayInTimeZone,
  readString,
  assertValid,
  validateRegister,
  validateLogin,
};
