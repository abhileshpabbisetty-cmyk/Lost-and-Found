'use strict';

/**
 * SQL for the `item_images` table. Photos are stored as bytea in Postgres
 * rather than on disk, so they survive a redeploy on hosts with an ephemeral
 * filesystem (Render, Heroku, most container platforms).
 */

const db = require('../config/db');

async function create({ itemId, mimeType, byteSize, data }, runner = db) {
  const { rows } = await runner.query(
    `insert into item_images (item_id, mime_type, byte_size, data)
     values ($1, $2, $3, $4)
     returning id, item_id, mime_type, byte_size, created_at`,
    [itemId, mimeType, byteSize, data]
  );
  return rows[0];
}

/** Returns the raw row including the binary buffer. */
async function findById(id, runner = db) {
  const { rows } = await runner.query(
    'select id, item_id, mime_type, byte_size, data from item_images where id = $1 limit 1',
    [id]
  );
  return rows[0] || null;
}

async function remove(id, runner = db) {
  await runner.query('delete from item_images where id = $1', [id]);
}

async function count(runner = db) {
  const { rows } = await runner.query('select count(*)::int as total from item_images');
  return rows[0].total;
}

module.exports = { create, findById, remove, count };
