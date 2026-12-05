'use strict';

require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

const PLACEHOLDER_SECRET = 'change-this-to-a-long-random-secret-string';

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const databaseUrl = required(
  'DATABASE_URL',
  isProduction ? undefined : 'postgres://postgres:postgres@127.0.0.1:5432/campus_lost_and_found'
);

const isLocalDatabase = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);
const dbSsl = process.env.DB_SSL ? process.env.DB_SSL === 'true' : !isLocalDatabase;

const config = {
  nodeEnv: NODE_ENV,
  isProduction,
  port: Number(process.env.PORT) || 5000,
  databaseUrl,
  dbSsl,
  pgPoolMax: Number(process.env.PG_POOL_MAX) || 10,

  trustProxyHops: Number.isFinite(Number(process.env.TRUST_PROXY_HOPS))
    ? Number(process.env.TRUST_PROXY_HOPS)
    : isProduction
      ? 1
      : 0,

  timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata',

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

if (isProduction && (config.jwt.secret === PLACEHOLDER_SECRET || config.jwt.secret.includes('change-me'))) {

  console.warn('[warn] JWT_SECRET is still the example value. Set a real secret before deploying.');
}

module.exports = config;
