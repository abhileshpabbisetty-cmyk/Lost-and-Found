'use strict';

/**
 * All SQL that touches the `users` table lives here.
 * Controllers never build SQL, repositories never touch req/res.
 */

const db = require('../config/db');

const PUBLIC_COLUMNS = 'id, name, email, role, department, phone, is_active, created_at, updated_at';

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

/**
 * @param {string} email
 * @param {{ withPassword?: boolean }} options
 */
async function findByEmail(email, { withPassword = false } = {}) {
  const columns = withPassword ? `${PUBLIC_COLUMNS}, password_hash` : PUBLIC_COLUMNS;
  const { rows } = await db.query(
    `select ${columns} from users where lower(email) = lower($1) limit 1`,
    [email]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await db.query(`select ${PUBLIC_COLUMNS} from users where id = $1 limit 1`, [id]);
  return rows[0] || null;
}

async function create({ name, email, passwordHash, role = 'user', department = '', phone = '' }) {
  const { rows } = await db.query(
    `insert into users (name, email, password_hash, role, department, phone)
     values ($1, $2, $3, $4, $5, $6)
     returning ${PUBLIC_COLUMNS}`,
    [name, email.toLowerCase(), passwordHash, role, department, phone]
  );
  return rows[0];
}

/** Only the three profile fields a user may change themselves. */
const PROFILE_FIELDS = { name: 'name', department: 'department', phone: 'phone' };

async function updateProfile(id, updates) {
  const assignments = [];
  const values = [];

  Object.entries(updates).forEach(([field, value]) => {
    const column = PROFILE_FIELDS[field];
    if (!column) return;
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  });

  if (assignments.length === 0) return findById(id);

  values.push(id);
  const { rows } = await db.query(
    `update users set ${assignments.join(', ')}, updated_at = now()
     where id = $${values.length}
     returning ${PUBLIC_COLUMNS}`,
    values
  );
  return rows[0] || null;
}

async function count() {
  const { rows } = await db.query('select count(*)::int as total from users');
  return rows[0].total;
}

module.exports = { mapUser, findByEmail, findById, create, updateProfile, count };
