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
  max: config.pgPoolMax,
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

/**
 * Runs `work` inside a transaction. `work` receives a query function bound to
 * the transaction's client, so several statements either all apply or none do.
 */
async function withTransaction(work) {
  const client = await pool.connect();
  const tx = {
    query: (text, params = []) => client.query(text, params),
  };
  try {
    await client.query('begin');
    const result = await work(tx);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Cheap round-trip used by the readiness endpoint. */
async function ping() {
  const { rows } = await pool.query('select now() as now');
  return rows[0].now;
}

async function close() {
  await pool.end();
}

module.exports = { query, withTransaction, ping, close, pool };
