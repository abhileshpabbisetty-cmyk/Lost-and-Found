'use strict';

/**
 * Creates the tables, indexes and view in the target PostgreSQL database, then
 * applies any pending migration files in src/db/migrations.
 *
 *   npm run db:init
 *
 * Safe to run more than once: the schema uses IF NOT EXISTS, and a migration
 * that has already been applied is reported as skipped rather than fatal.
 */

const fs = require('fs/promises');
const path = require('path');
const db = require('../src/config/db');

// PostgreSQL error codes meaning "that object is already there".
const ALREADY_APPLIED = new Set(['42701', '42P07', '42710', '42P16']);

async function main() {
  const schemaPath = path.join(__dirname, '..', 'src', 'db', 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');

  console.log('[db:init] applying src/db/schema.sql ...');
  await db.query(sql);
  console.log('[db:init] schema applied');

  const migrationsDir = path.join(__dirname, '..', 'src', 'db', 'migrations');
  const files = (await fs.readdir(migrationsDir).catch(() => [])).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    const statement = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    try {
      await db.query(statement);
      console.log(`[db:init] migration applied: ${file}`);
    } catch (err) {
      if (ALREADY_APPLIED.has(err.code) || /already exists/i.test(err.message)) {
        console.log(`[db:init] migration already applied: ${file}`);
      } else {
        throw err;
      }
    }
  }

  const { rows } = await db.query(
    `select table_name from information_schema.tables
     where table_schema = 'public' order by table_name`
  );
  console.log('[db:init] tables:', rows.map((r) => r.table_name).join(', '));

  await db.close();
}

main().catch(async (err) => {
  console.error('[db:init] failed:', err.message);
  await db.close().catch(() => {});
  process.exit(1);
});
