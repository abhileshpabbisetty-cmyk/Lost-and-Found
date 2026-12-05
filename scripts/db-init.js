'use strict';

/**
 * Creates the tables, indexes and view in the target PostgreSQL database.
 * Safe to run more than once.
 *
 *   npm run db:init
 */

const fs = require('fs/promises');
const path = require('path');
const db = require('../src/config/db');

async function main() {
  const schemaPath = path.join(__dirname, '..', 'src', 'db', 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf8');

  console.log('[db:init] applying src/db/schema.sql ...');
  await db.query(sql);
  console.log('[db:init] schema applied');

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
