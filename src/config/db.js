'use strict';

/**
 * PostgreSQL connection pool (Supabase).
 *
 * Repositories call `db.query(...)` rather than importing `pg` directly, which
 * keeps the SQL in one place and lets the integration tests swap in an
 * in-memory database (see scripts/api-test.js).
 */

const { Pool } = require('pg');
const config = require('./env');

const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.dbSsl ? { rejectUnauthorized: false } : false,
  max: Number(process.env.PG_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error('[db] unexpected idle client error:', err.message);
});

async function query(text, params = []) {
  return pool.query(text, params);
}

/** Cheap round-trip used by the readiness endpoint. */
async function ping() {
  const { rows } = await pool.query('select now() as now');
  return rows[0].now;
}

async function close() {
  await pool.end();
}

module.exports = { query, ping, close, pool };
