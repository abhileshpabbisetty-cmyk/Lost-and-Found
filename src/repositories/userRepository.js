'use strict';

/**
 * All SQL that touches the `users` table lives here.
 * Controllers never build SQL, repositories never touch req/res.
 */

const db = require('../config/db');

const PUBLIC_COLUMNS =
  'id, name, email, role, department, phone, is_active, token_version, created_at, updated_at';

/** Turns a database row into the shape the API returns. */
function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    department: row.department || '',
    phone: row.phone || '',
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

async function findByEmail(email, { withPassword = false, runner = db } = {}) {
  const columns = withPassword ? `${PUBLIC_COLUMNS}, password_hash` : PUBLIC_COLUMNS;
  const { rows } = await runner.query(
    `select ${columns} from users where lower(email) = lower($1) limit 1`,
    [email]
  );
  return rows[0] || null;
}

async function findById(id, { runner = db } = {}) {
  const { rows } = await runner.query(`select ${PUBLIC_COLUMNS} from users where id = $1 limit 1`, [id]);
  return rows[0] || null;
}

async function create({ name, email, passwordHash, role = 'user', department = '', phone = '' }, runner = db) {
  const { rows } = await runner.query(
    `insert into users (name, email, password_hash, role, department, phone)
     values ($1, $2, $3, $4, $5, $6)
     returning ${PUBLIC_COLUMNS}`,
    [name, email.toLowerCase(), passwordHash, role, department, phone]
  );
  return rows[0];
}

/** Only the three profile fields a user may change themselves. */
const PROFILE_FIELDS = { name: 'name', department: 'department', phone: 'phone' };

async function updateProfile(id, updates, runner = db) {
  const assignments = [];
  const values = [];

  Object.entries(updates).forEach(([field, value]) => {
    const column = PROFILE_FIELDS[field];
    if (!column || value === undefined) return;
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  });

  if (assignments.length === 0) return findById(id, { runner });

  values.push(id);
  const { rows } = await runner.query(
    `update users set ${assignments.join(', ')}, updated_at = now()
     where id = $${values.length}
     returning ${PUBLIC_COLUMNS}`,
    values
  );
  return rows[0] || null;
}

/**
 * Invalidates every token issued to this user so far. Called on logout, which
 * makes "log out" mean something: a copied JWT stops working immediately
 * instead of staying valid for its full lifetime.
 */
async function bumpTokenVersion(id, runner = db) {
  const { rows } = await runner.query(
    'update users set token_version = token_version + 1 where id = $1 returning token_version',
    [id]
  );
  return rows[0] ? rows[0].token_version : null;
}

async function setPassword(id, passwordHash, runner = db) {
  const { rows } = await runner.query(
    `update users set password_hash = $1, token_version = token_version + 1, updated_at = now()
     where id = $2 returning id`,
    [passwordHash, id]
  );
  return rows.length > 0;
}

async function count(runner = db) {
  const { rows } = await runner.query('select count(*)::int as total from users');
  return rows[0].total;
}

module.exports = {
  mapUser,
  findByEmail,
  findById,
  create,
  updateProfile,
  bumpTokenVersion,
  setPassword,
  count,
};
