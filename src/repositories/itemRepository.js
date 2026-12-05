'use strict';

/**
 * All SQL that touches the `items` table.
 * Every query is parameterised; filters and sort orders are whitelisted.
 * Each function takes an optional query runner so it can join a transaction.
 */

const db = require('../config/db');

const OWNER_JOIN = 'join users u on u.id = i.owner_id';

const OWNER_COLUMNS = `
  u.name       as owner_name,
  u.department as owner_department,
  u.email      as owner_email,
  u.phone      as owner_phone`;

// Whitelist: a caller can never inject an arbitrary ORDER BY expression.
const SORT_SQL = {
  newest: 'i.created_at desc',
  oldest: 'i.created_at asc',
  date_desc: 'i.date_lost_or_found desc',
  date_asc: 'i.date_lost_or_found asc',
  title_asc: 'i.title asc',
};

/**
 * Shapes a database row for the API.
 * The owner's email and phone are only included when the caller is signed in;
 * anonymous visitors get the name and department, which is enough to identify
 * the person without publishing their contact details to the whole internet.
 */
function mapItem(row, { includeContact = false } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    location: row.location,
    locationDetail: row.location_detail || '',
    type: row.type,
    dateLostOrFound: row.date_lost_or_found,
    status: row.status,
    imageUrl: row.image_url || '',
    contactInfo: row.contact_info || '',
    views: row.views,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    owner:
      row.owner_name === undefined
        ? undefined
        : {
            id: row.owner_id,
            name: row.owner_name,
            department: row.owner_department || '',
            ...(includeContact
              ? { email: row.owner_email || '', phone: row.owner_phone || '' }
              : {}),
          },
  };
}

/** Builds the shared WHERE clause for the list endpoint. */
function buildWhere(filters = {}) {
  const conditions = [];
  const values = [];
  const bind = (value) => {
    values.push(value);
    return `$${values.length}`;
  };

  if (filters.q) {
    // Escape the ILIKE wildcards so a search for "50%" is a literal search
    // rather than a pattern that matches everything.
    const escaped = String(filters.q).replace(/([\\%_])/g, '\\$1');
    const placeholder = bind(`%${escaped}%`);
    conditions.push(
      `(i.title ilike ${placeholder} or i.description ilike ${placeholder} or i.location_detail ilike ${placeholder})`
    );
  }
  if (filters.category) conditions.push(`i.category = ${bind(filters.category)}`);
  if (filters.location) conditions.push(`i.location = ${bind(filters.location)}`);
  if (filters.type) conditions.push(`i.type = ${bind(filters.type)}`);
  if (filters.status) conditions.push(`i.status = ${bind(filters.status)}`);
  if (filters.from) conditions.push(`i.date_lost_or_found >= ${bind(filters.from)}`);
  if (filters.to) conditions.push(`i.date_lost_or_found <= ${bind(filters.to)}`);

  return {
    sql: conditions.length ? `where ${conditions.join(' and ')}` : '',
    values,
  };
}

async function list({ filters = {}, sort = 'newest', page = 1, limit = 12, includeContact = false, runner = db } = {}) {
  const where = buildWhere(filters);
  const orderBy = Object.prototype.hasOwnProperty.call(SORT_SQL, sort) ? SORT_SQL[sort] : SORT_SQL.newest;

  const countResult = await runner.query(
    `select count(*)::int as total from items i ${where.sql}`,
    where.values
  );
  const total = countResult.rows[0].total;

  const values = [...where.values, limit, (page - 1) * limit];
  const limitPlaceholder = `$${values.length - 1}`;
  const offsetPlaceholder = `$${values.length}`;

  const { rows } = await runner.query(
    `select i.*, ${OWNER_COLUMNS}
     from items i ${OWNER_JOIN}
     ${where.sql}
     order by ${orderBy}, i.id
     limit ${limitPlaceholder} offset ${offsetPlaceholder}`,
    values
  );

  return { items: rows.map((row) => mapItem(row, { includeContact })), total };
}

async function findById(id, { includeContact = false, runner = db } = {}) {
  const { rows } = await runner.query(
    `select i.*, ${OWNER_COLUMNS} from items i ${OWNER_JOIN} where i.id = $1 limit 1`,
    [id]
  );
  return mapItem(rows[0], { includeContact });
}

/**
 * Increments the view counter and returns the listing in a single round trip.
 * `excludeOwner` lets the owner open their own listing without inflating it.
 */
async function viewAndFind(id, { includeContact = false, excludeOwner = null, runner = db } = {}) {
  const values = [id];
  let ownerClause = '';
  if (excludeOwner) {
    values.push(excludeOwner);
    ownerClause = 'and owner_id <> $2';
  }

  const { rows } = await runner.query(
    `with bumped as (
       update items set views = views + 1 where id = $1 ${ownerClause} returning *
     )
     select i.*, ${OWNER_COLUMNS} from bumped i ${OWNER_JOIN}`,
    values
  );
  return mapItem(rows[0], { includeContact });
}

async function listByOwner(ownerId, { limit = 100, offset = 0, runner = db } = {}) {
  const { rows } = await runner.query(
    `select i.*, ${OWNER_COLUMNS} from items i ${OWNER_JOIN}
     where i.owner_id = $1 order by i.created_at desc limit $2 offset $3`,
    [ownerId, limit, offset]
  );
  return rows.map((row) => mapItem(row, { includeContact: true }));
}

async function countByOwner(ownerId, { runner = db } = {}) {
  const { rows } = await runner.query('select count(*)::int as total from items where owner_id = $1', [ownerId]);
  return rows[0].total;
}

async function create(payload, ownerId, runner = db) {
  const { rows } = await runner.query(
    `insert into items
       (owner_id, title, description, category, location, location_detail,
        type, date_lost_or_found, status, image_url, contact_info)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     returning id`,
    [
      ownerId,
      payload.title,
      payload.description,
      payload.category,
      payload.location,
      payload.locationDetail || '',
      payload.type,
      payload.dateLostOrFound,
      payload.status || 'open',
      payload.imageUrl || '',
      payload.contactInfo || '',
    ]
  );
  return findById(rows[0].id, { includeContact: true, runner });
}

// API field name -> database column. Anything else is ignored.
const UPDATABLE = {
  title: 'title',
  description: 'description',
  category: 'category',
  location: 'location',
  locationDetail: 'location_detail',
  type: 'type',
  dateLostOrFound: 'date_lost_or_found',
  status: 'status',
  imageUrl: 'image_url',
  contactInfo: 'contact_info',
};

async function update(id, payload, runner = db) {
  const assignments = [];
  const values = [];

  Object.entries(payload).forEach(([field, value]) => {
    const column = UPDATABLE[field];
    if (!column || value === undefined) return;
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  });

  if (assignments.length === 0) return findById(id, { includeContact: true, runner });

  values.push(id);
  const { rows } = await runner.query(
    `update items set ${assignments.join(', ')}, updated_at = now()
     where id = $${values.length}
     returning id`,
    values
  );

  if (rows.length === 0) return null;
  return findById(id, { includeContact: true, runner });
}

async function remove(id, runner = db) {
  const { rows } = await runner.query('delete from items where id = $1 returning image_url', [id]);
  return rows[0] || null;
}

async function stats(runner = db) {
  const { rows } = await runner.query('select * from item_stats');
  return rows[0];
}

module.exports = {
  list,
  findById,
  viewAndFind,
  listByOwner,
  countByOwner,
  create,
  update,
  remove,
  stats,
  buildWhere,
  mapItem,
  SORT_SQL,
};
