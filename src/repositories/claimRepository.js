'use strict';

/**
 * SQL for the `claims` table: a user asserting that a found item is theirs.
 */

const db = require('../config/db');

const CLAIM_COLUMNS = `
  c.id,
  c.item_id,
  c.claimant_id,
  c.message,
  c.proof,
  c.status,
  c.review_note,
  c.reviewed_at,
  c.created_at,
  i.title   as item_title,
  i.type    as item_type,
  i.status  as item_status,
  i.owner_id as item_owner_id,
  u.name    as claimant_name,
  u.email   as claimant_email,
  u.department as claimant_department`;

const CLAIM_JOINS = `
  join items i on i.id = c.item_id
  join users u on u.id = c.claimant_id`;

function mapClaim(row) {
  if (!row) return null;
  return {
    id: row.id,
    itemId: row.item_id,
    itemTitle: row.item_title,
    itemType: row.item_type,
    itemStatus: row.item_status,
    itemOwnerId: row.item_owner_id,
    message: row.message,
    proof: row.proof || '',
    status: row.status,
    reviewNote: row.review_note || '',
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    claimant: {
      id: row.claimant_id,
      name: row.claimant_name,
      email: row.claimant_email,
      department: row.claimant_department || '',
    },
  };
}

async function create({ itemId, claimantId, message, proof }, runner = db) {
  const { rows } = await runner.query(
    `insert into claims (item_id, claimant_id, message, proof)
     values ($1, $2, $3, $4)
     returning id`,
    [itemId, claimantId, message, proof || '']
  );
  return findById(rows[0].id, runner);
}

async function findById(id, runner = db) {
  const { rows } = await runner.query(
    `select ${CLAIM_COLUMNS} from claims c ${CLAIM_JOINS} where c.id = $1 limit 1`,
    [id]
  );
  return mapClaim(rows[0]);
}

/** Claims raised by this user. */
async function listByClaimant(claimantId, runner = db) {
  const { rows } = await runner.query(
    `select ${CLAIM_COLUMNS} from claims c ${CLAIM_JOINS}
     where c.claimant_id = $1 order by c.created_at desc`,
    [claimantId]
  );
  return rows.map(mapClaim);
}

/** Claims raised against listings this user owns. */
async function listForOwner(ownerId, runner = db) {
  const { rows } = await runner.query(
    `select ${CLAIM_COLUMNS} from claims c ${CLAIM_JOINS}
     where i.owner_id = $1 order by c.created_at desc`,
    [ownerId]
  );
  return rows.map(mapClaim);
}

/** Every claim, for the admin dashboard. */
async function listAll({ status } = {}, runner = db) {
  const values = [];
  let where = '';
  if (status) {
    values.push(status);
    where = 'where c.status = $1';
  }
  const { rows } = await runner.query(
    `select ${CLAIM_COLUMNS} from claims c ${CLAIM_JOINS} ${where} order by c.created_at desc`,
    values
  );
  return rows.map(mapClaim);
}

async function findExisting(itemId, claimantId, runner = db) {
  const { rows } = await runner.query(
    'select id from claims where item_id = $1 and claimant_id = $2 limit 1',
    [itemId, claimantId]
  );
  return rows[0] || null;
}

async function setStatus(id, { status, reviewedBy, reviewNote }, runner = db) {
  const { rows } = await runner.query(
    `update claims
     set status = $1, reviewed_by = $2, reviewed_at = now(), review_note = $3, updated_at = now()
     where id = $4
     returning id`,
    [status, reviewedBy, reviewNote || '', id]
  );
  if (rows.length === 0) return null;
  return findById(id, runner);
}

/** When one claim is approved, the remaining pending ones on that item lose. */
async function rejectOtherPending(itemId, keepClaimId, reviewedBy, note, runner = db) {
  const { rows } = await runner.query(
    `update claims
     set status = 'rejected', reviewed_by = $2, reviewed_at = now(), review_note = $3, updated_at = now()
     where item_id = $1 and id <> $4 and status = 'pending'
     returning id`,
    [itemId, reviewedBy, note, keepClaimId]
  );
  return rows.length;
}

async function countsByStatus(runner = db) {
  const { rows } = await runner.query(
    'select status, count(*)::int as count from claims group by status'
  );
  return rows;
}

async function count(runner = db) {
  const { rows } = await runner.query('select count(*)::int as total from claims');
  return rows[0].total;
}

module.exports = {
  create,
  findById,
  listByClaimant,
  listForOwner,
  listAll,
  findExisting,
  setStatus,
  rejectOtherPending,
  countsByStatus,
  count,
  mapClaim,
};
