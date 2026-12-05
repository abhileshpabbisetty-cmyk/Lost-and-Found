'use strict';

/**
 * Reads and validates every environment variable the app needs, once.
 * Nothing else in the codebase touches process.env.
 */

require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const databaseUrl = required(
  'DATABASE_URL',
  isProduction ? undefined : 'postgres://postgres:postgres@127.0.0.1:5432/campus_lost_and_found'
);

// Supabase (and every hosted Postgres) requires TLS; a local server does not.
const isLocalDatabase = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
const dbSsl = process.env.DB_SSL ? process.env.DB_SSL === 'true' : !isLocalDatabase;

const config = {
  nodeEnv: NODE_ENV,
  isProduction,
  port: Number(process.env.PORT) || 5000,
  databaseUrl,
  dbSsl,
  jwt: {
    secret: required('JWT_SECRET', isProduction ? undefined : 'dev-only-insecure-secret-change-me'),
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    bucket: process.env.SUPABASE_STORAGE_BUCKET || 'item-images',
  },
  corsOrigin: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 2,
};

config.supabase.enabled = Boolean(config.supabase.url && config.supabase.serviceRoleKey);

if (isProduction && config.jwt.secret.includes('change-me')) {
  // eslint-disable-next-line no-console
  console.warn('[warn] JWT_SECRET looks like a placeholder. Set a real secret before deploying.');
}

module.exports = config;
