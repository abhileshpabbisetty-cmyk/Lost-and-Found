'use strict';

/**
 * Central place for reading and validating environment variables.
 * Everything the app needs from process.env is read exactly once here,
 * so the rest of the code never touches process.env directly.
 */

require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) {
    // Fail fast: a missing critical setting is better caught at boot than at runtime.
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const config = {
  nodeEnv: NODE_ENV,
  isProduction,
  port: Number(process.env.PORT) || 5000,
  mongoUri: required('MONGODB_URI', 'mongodb://127.0.0.1:27017/campus_lost_and_found'),
  jwt: {
    secret: required('JWT_SECRET', isProduction ? undefined : 'dev-only-insecure-secret-change-me'),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  corsOrigin: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 2,
};

if (isProduction && config.jwt.secret.includes('change-me')) {
  // eslint-disable-next-line no-console
  console.warn('[warn] JWT_SECRET looks like a placeholder. Set a real secret before deploying.');
}

module.exports = config;
