'use strict';

/**
 * End-to-end API test.
 *
 * Runs the real Express app against an in-memory PostgreSQL (pg-mem), so the
 * whole flow - schema, SQL, validation, authentication, authorization - can be
 * verified without needing a database server:
 *
 *   npm run test:api
 *
 * pg-mem does not implement every Postgres function, so the two the schema
 * relies on (gen_random_uuid, char_length) are registered below. The SQL in
 * src/repositories is executed unchanged.
 */

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/test';
process.env.DB_SSL = 'false';
process.env.JWT_SECRET = 'test-secret-used-only-by-the-api-test';

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { newDb, DataType } = require('pg-mem');

let passed = 0;
let failed = 0;

function check(name, condition, extra = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name}${extra ? ` -> ${extra}` : ''}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

async function main() {
  // ---------------------------------------------------------------------
  // 1. In-memory PostgreSQL
  // ---------------------------------------------------------------------
  const mem = newDb();
  mem.public.registerFunction({
    name: 'gen_random_uuid',
    returns: DataType.uuid,
    implementation: () => randomUUID(),
    impure: true,
  });
  mem.public.registerFunction({
    name: 'char_length',
    args: [DataType.text],
    returns: DataType.integer,
    implementation: (value) => String(value).length,
  });

  const pgAdapter = mem.adapters.createPg();
  const pool = new pgAdapter.Pool();

  // Swap the real pool for the in-memory one before the app is loaded.
  const db = require('../src/config/db');
  db.query = (text, params = []) => pool.query(text, params);
  db.ping = async () => (await pool.query('select now() as now')).rows[0].now;
  db.close = async () => pool.end();

  // The app opens real transactions through pool.connect(); pg-mem supports
  // BEGIN/COMMIT, so the same logic runs here unchanged.
  db.withTransaction = async (work) => {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const result = await work({ query: (text, params = []) => client.query(text, params) });
      await client.query('commit');
      return result;
    } catch (err) {
      await client.query('rollback').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  };

  const schema = fs.readFileSync(path.join(__dirname, '..', 'src', 'db', 'schema.sql'), 'utf8');
  await pool.query(schema);
  console.log('[setup] schema applied to in-memory Postgres');

  const app = require('../src/app');
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const api = async (method, url, { body, token, form } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (form) {
      payload = form;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(base + url, { method, headers, body: payload });
    let json = null;
    try {
      json = await res.json();
    } catch (_err) {
      json = null;
    }
    return { status: res.status, body: json };
  };

  const today = new Date().toISOString().slice(0, 10);

  // ---------------------------------------------------------------------
  // 2. Health
  // ---------------------------------------------------------------------
  section('1. Health');
  const health = await api('GET', '/api/health');
  check('GET /api/health returns 200', health.status === 200);
  const healthDb = await api('GET', '/api/health/db');
  check('GET /api/health/db reports the database is up', healthDb.status === 200 && healthDb.body.data.database === 'up');

  // ---------------------------------------------------------------------
  // 3. Registration and login
  // ---------------------------------------------------------------------
  section('2. Registration and login');
  const register = await api('POST', '/api/auth/register', {
    body: { name: 'Test Student', email: 'student@test.edu', password: 'Password@123' },
  });
  check('register returns 201', register.status === 201, JSON.stringify(register.body));
  check('register returns a token', typeof register.body?.data?.token === 'string');
  check('register never returns the password', !('password' in (register.body?.data?.user || {})) && !('password_hash' in (register.body?.data?.user || {})));
  check('new accounts get the user role', register.body?.data?.user?.role === 'user');

  const duplicate = await api('POST', '/api/auth/register', {
    body: { name: 'Test Student', email: 'STUDENT@test.edu', password: 'Password@123' },
  });
  check('duplicate email (different case) returns 409', duplicate.status === 409, `got ${duplicate.status}`);

  const badRegister = await api('POST', '/api/auth/register', {
    body: { name: 'A', email: 'nope', password: '123' },
  });
  check('invalid registration returns 400', badRegister.status === 400);
  check('validation lists every bad field', ['name', 'email', 'password'].every((f) => badRegister.body?.errors?.[f]));

  const login = await api('POST', '/api/auth/login', {
    body: { email: 'student@test.edu', password: 'Password@123' },
  });
  check('login returns 200 with a token', login.status === 200 && typeof login.body?.data?.token === 'string');
  const studentToken = login.body?.data?.token;

  const wrongPassword = await api('POST', '/api/auth/login', {
    body: { email: 'student@test.edu', password: 'WrongPassword1' },
  });
  check('wrong password returns 401', wrongPassword.status === 401);
  check('failure message is generic', wrongPassword.body?.message === 'Invalid email or password');

  const unknownEmail = await api('POST', '/api/auth/login', {
    body: { email: 'nobody@test.edu', password: 'Password@123' },
  });
  check('unknown email returns the same 401 message', unknownEmail.body?.message === wrongPassword.body?.message);

  const me = await api('GET', '/api/auth/me', { token: studentToken });
  check('GET /api/auth/me works with a token', me.status === 200 && me.body?.data?.user?.email === 'student@test.edu');

  const meNoToken = await api('GET', '/api/auth/me');
  check('GET /api/auth/me without a token returns 401', meNoToken.status === 401);

  const meBadToken = await api('GET', '/api/auth/me', { token: 'not.a.real.token' });
  check('GET /api/auth/me with an invalid token returns 401', meBadToken.status === 401);

  const profileUpdate = await api('PATCH', '/api/auth/me', {
    token: studentToken,
    body: { department: 'B.Tech Computer Science', phone: '9876543210' },
  });
  check('profile update returns 200', profileUpdate.status === 200);
  check('profile update is persisted', profileUpdate.body?.data?.user?.department === 'B.Tech Computer Science');

  // ---------------------------------------------------------------------
  // 4. Create listings
  // ---------------------------------------------------------------------
  section('3. Creating listings');
  const create = await api('POST', '/api/items', {
    token: studentToken,
    body: {
      title: 'Black Dell Laptop Charger',
      description: '65W Dell charger with a white sticker on the brick, left in the library.',
      category: 'Electronics',
      location: 'Central Library',
      type: 'found',
      dateLostOrFound: today,
    },
  });
  check('create listing returns 201', create.status === 201, JSON.stringify(create.body));
  check('listing is owned by the caller', create.body?.data?.item?.owner?.email === 'student@test.edu');
  check('listing starts with status open', create.body?.data?.item?.status === 'open');
  const itemId = create.body?.data?.item?.id;

  const createNoAuth = await api('POST', '/api/items', {
    body: { title: 'Nope', description: 'Should never be created.', category: 'Other', location: 'Other', type: 'lost', dateLostOrFound: today },
  });
  check('create without a token returns 401', createNoAuth.status === 401);

  const createInvalid = await api('POST', '/api/items', {
    token: studentToken,
    body: { title: 'ab', description: 'short', category: 'Spaceships', location: 'Moon Base', type: 'stolen', dateLostOrFound: '2099-01-01' },
  });
  check('invalid listing returns 400', createInvalid.status === 400);
  check(
    'every invalid field is reported',
    ['title', 'description', 'category', 'location', 'type', 'dateLostOrFound'].every((f) => createInvalid.body?.errors?.[f]),
    JSON.stringify(createInvalid.body?.errors)
  );

  // A second and third listing so search, filters and pagination have data.
  const second = await api('POST', '/api/items', {
    token: studentToken,
    body: {
      title: 'Brown Leather Wallet',
      description: 'Brown bi-fold wallet lost between the academic block and the bus stop.',
      category: 'Wallets & Purses',
      location: 'Main Academic Block',
      type: 'lost',
      dateLostOrFound: '2026-11-01',
    },
  });
  check('second listing created', second.status === 201);

  const third = await api('POST', '/api/items', {
    token: studentToken,
    body: {
      title: 'Hostel Room Keys',
      description: 'Two keys on a red keyring found outside the hostel block.',
      category: 'Keys',
      location: 'Hostel Block B',
      type: 'found',
      dateLostOrFound: '2026-11-15',
    },
  });
  check('third listing created', third.status === 201);

  // ---------------------------------------------------------------------
  // 5. Retrieval, search, filters, sorting, pagination
  // ---------------------------------------------------------------------
  section('4. Retrieval, search, filters and sorting');
  const all = await api('GET', '/api/items');
  check('GET /api/items returns 200', all.status === 200);
  check('all three listings are returned', all.body?.data?.items?.length === 3, `got ${all.body?.data?.items?.length}`);
  check('pagination total is correct', all.body?.data?.pagination?.total === 3);

  const search = await api('GET', '/api/items?q=charger');
  check('keyword search finds the charger', search.body?.data?.items?.length === 1 && search.body.data.items[0].title.includes('Charger'));

  const searchCase = await api('GET', '/api/items?q=WALLET');
  check('keyword search is case-insensitive', searchCase.body?.data?.items?.length === 1);

  const searchNone = await api('GET', '/api/items?q=spaceship');
  check('keyword with no match returns an empty list', searchNone.body?.data?.items?.length === 0);

  const filterType = await api('GET', '/api/items?type=lost');
  check('filter by type=lost returns only lost items', filterType.body?.data?.items?.every((i) => i.type === 'lost'));

  const filterCategory = await api('GET', '/api/items?category=Electronics');
  check('filter by category works', filterCategory.body?.data?.items?.length === 1);

  const filterLocation = await api('GET', '/api/items?location=Hostel%20Block%20B');
  check('filter by campus location works', filterLocation.body?.data?.items?.length === 1);

  const junkFilter = await api('GET', '/api/items?category=Spaceships&type=stolen');
  check('unknown filter values are ignored, not fatal', junkFilter.status === 200 && junkFilter.body?.data?.items?.length === 3);

  const sortDate = await api('GET', '/api/items?sort=date_desc');
  const dates = sortDate.body?.data?.items?.map((i) => new Date(i.dateLostOrFound).getTime()) || [];
  check(
    'sort=date_desc orders by the lost/found date',
    dates.length === 3 && dates.every((value, index) => index === 0 || dates[index - 1] >= value)
  );

  const sortTitle = await api('GET', '/api/items?sort=title_asc');
  const titles = sortTitle.body?.data?.items?.map((i) => i.title) || [];
  check('sort=title_asc orders alphabetically', titles.join('|') === [...titles].sort().join('|'));

  const page = await api('GET', '/api/items?limit=2&page=2');
  check('pagination returns the second page', page.body?.data?.items?.length === 1 && page.body?.data?.pagination?.pages === 2);

  const single = await api('GET', `/api/items/${itemId}`);
  check('GET /api/items/:id returns the listing', single.status === 200 && single.body?.data?.item?.id === itemId);
  check('view counter increments', single.body?.data?.item?.views === 1);

  const badId = await api('GET', '/api/items/not-a-uuid');
  check('malformed id returns 400', badId.status === 400, `got ${badId.status}`);

  const missing = await api('GET', '/api/items/00000000-0000-4000-8000-000000000000');
  check('missing item returns 404', missing.status === 404, `got ${missing.status}`);

  const mine = await api('GET', '/api/items/mine', { token: studentToken });
  check('GET /api/items/mine returns my three listings', mine.body?.data?.items?.length === 3);

  const mineNoAuth = await api('GET', '/api/items/mine');
  check('GET /api/items/mine without a token returns 401', mineNoAuth.status === 401);

  // ---------------------------------------------------------------------
  // 6. Update and delete, plus ownership rules
  // ---------------------------------------------------------------------
  section('5. Update, delete and authorization');
  const update = await api('PATCH', `/api/items/${itemId}`, {
    token: studentToken,
    body: { status: 'returned', description: 'Updated: the charger has been returned to its owner.' },
  });
  check('owner can update the listing', update.status === 200);
  check('updated status is stored', update.body?.data?.item?.status === 'returned');
  check('updated description is stored', update.body?.data?.item?.description.startsWith('Updated'));

  const badStatus = await api('PATCH', `/api/items/${itemId}`, { token: studentToken, body: { status: 'teleported' } });
  check('invalid status returns 400', badStatus.status === 400);

  const emptyUpdate = await api('PATCH', `/api/items/${itemId}`, { token: studentToken, body: {} });
  check('empty update returns 400', emptyUpdate.status === 400);

  const updateNoAuth = await api('PATCH', `/api/items/${itemId}`, { body: { status: 'closed' } });
  check('update without a token returns 401', updateNoAuth.status === 401);

  // A second user must not be able to touch the first user's listing.
  const other = await api('POST', '/api/auth/register', {
    body: { name: 'Other Student', email: 'other@test.edu', password: 'Password@123' },
  });
  const otherToken = other.body?.data?.token;

  const forbiddenUpdate = await api('PATCH', `/api/items/${itemId}`, { token: otherToken, body: { status: 'closed' } });
  check("another user cannot update someone else's listing (403)", forbiddenUpdate.status === 403, `got ${forbiddenUpdate.status}`);

  const forbiddenDelete = await api('DELETE', `/api/items/${itemId}`, { token: otherToken });
  check("another user cannot delete someone else's listing (403)", forbiddenDelete.status === 403, `got ${forbiddenDelete.status}`);

  const otherMine = await api('GET', '/api/items/mine', { token: otherToken });
  check('a new user starts with no listings', otherMine.body?.data?.items?.length === 0);

  // Admin created directly in the database (never through the API).
  const bcrypt = require('bcryptjs');
  const userRepository = require('../src/repositories/userRepository');
  const adminRow = await userRepository.create({
    name: 'Portal Admin',
    email: 'admin@test.edu',
    passwordHash: await bcrypt.hash('Admin@12345', 10),
    role: 'admin',
  });
  check('admin account created directly in the database', adminRow.role === 'admin');

  const adminLogin = await api('POST', '/api/auth/login', {
    body: { email: 'admin@test.edu', password: 'Admin@12345' },
  });
  const adminToken = adminLogin.body?.data?.token;
  check('admin can log in', adminLogin.status === 200);

  const adminUpdate = await api('PATCH', `/api/items/${itemId}`, { token: adminToken, body: { status: 'closed' } });
  check('admin can update any listing', adminUpdate.status === 200 && adminUpdate.body?.data?.item?.status === 'closed');

  const remove = await api('DELETE', `/api/items/${itemId}`, { token: studentToken });
  check('owner can delete the listing', remove.status === 200);

  const gone = await api('GET', `/api/items/${itemId}`);
  check('deleted listing returns 404', gone.status === 404);

  const removeAgain = await api('DELETE', `/api/items/${itemId}`, { token: studentToken });
  check('deleting twice returns 404', removeAgain.status === 404);

  // ---------------------------------------------------------------------
  // 6b. Image upload and serving
  // ---------------------------------------------------------------------
  section('6. Image upload and serving');

  // ASCII payload on purpose: pg-mem stores bytea as text and mangles bytes
  // above 0x7f, which would fail here for reasons that have nothing to do with
  // the app. Real PostgreSQL stores arbitrary binary unchanged.
  const pngBytes = Buffer.from('PNG-DATA-ASCII-FIXTURE-0123456789');
  const uploadForm = new FormData();
  uploadForm.append('title', 'Item with a photo');
  uploadForm.append('description', 'This listing was created with an image attached to it.');
  uploadForm.append('category', 'Electronics');
  uploadForm.append('location', 'Central Library');
  uploadForm.append('type', 'found');
  uploadForm.append('dateLostOrFound', today);
  uploadForm.append('image', new Blob([pngBytes], { type: 'image/png' }), 'photo.png');

  const withImage = await api('POST', '/api/items', { token: studentToken, form: uploadForm });
  check('listing with an image returns 201', withImage.status === 201, JSON.stringify(withImage.body));

  const imageUrl = withImage.body?.data?.item?.imageUrl || '';
  const imageItemId = withImage.body?.data?.item?.id;
  check('image URL points at the image endpoint', imageUrl.startsWith('/api/images/'));

  const imageRes = await fetch(base + imageUrl);
  check('GET image returns 200', imageRes.status === 200);
  check('image content type is preserved', imageRes.headers.get('content-type') === 'image/png');
  const returnedBytes = Buffer.from(await imageRes.arrayBuffer());
  check('image bytes round-trip exactly', returnedBytes.equals(pngBytes));

  const badImageId = await fetch(`${base}/api/images/not-a-uuid`);
  check('malformed image id returns 400', badImageId.status === 400);

  const missingImage = await fetch(`${base}/api/images/00000000-0000-4000-8000-000000000000`);
  check('unknown image id returns 404', missingImage.status === 404);

  const badType = new FormData();
  badType.append('title', 'Text file upload');
  badType.append('description', 'Uploading a text file must be rejected by the file filter.');
  badType.append('category', 'Other');
  badType.append('location', 'Other');
  badType.append('type', 'lost');
  badType.append('dateLostOrFound', today);
  badType.append('image', new Blob([Buffer.from('not an image')], { type: 'text/plain' }), 'notes.txt');
  const rejectedType = await api('POST', '/api/items', { token: studentToken, form: badType });
  check('non-image upload is rejected with 400', rejectedType.status === 400, `got ${rejectedType.status}`);

  const replaceForm = new FormData();
  replaceForm.append('image', new Blob([Buffer.from('SECOND-IMAGE-ASCII-FIXTURE')], { type: 'image/jpeg' }), 'new.jpg');
  const replaced = await api('PATCH', `/api/items/${imageItemId}`, { token: studentToken, form: replaceForm });
  check('image can be replaced', replaced.status === 200, JSON.stringify(replaced.body));
  check('image URL changed after replacement', replaced.body?.data?.item?.imageUrl !== imageUrl);

  const oldImage = await fetch(base + imageUrl);
  check('the replaced image is deleted', oldImage.status === 404);

  const newImage = await fetch(base + replaced.body.data.item.imageUrl);
  check('the new image is served', newImage.status === 200);

  await api('DELETE', `/api/items/${imageItemId}`, { token: studentToken });
  const cascadeCheck = await fetch(base + replaced.body.data.item.imageUrl);
  check('deleting the listing deletes its image', cascadeCheck.status === 404);

  // ---------------------------------------------------------------------
  // 6c. Edge cases found during the audit
  // ---------------------------------------------------------------------
  section('6. Edge cases');

  // A token whose subject is not a UUID must be a 401, not a database error.
  const jwt = require('jsonwebtoken');
  const badSubToken = jwt.sign({ sub: 'not-a-uuid' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const badSub = await api('GET', '/api/auth/me', { token: badSubToken });
  check('token with a non-UUID subject returns 401', badSub.status === 401, `got ${badSub.status}`);

  // Unknown account id inside a valid token.
  const ghostToken = jwt.sign({ sub: '00000000-0000-4000-8000-000000000000' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const ghost = await api('GET', '/api/auth/me', { token: ghostToken });
  check('token for a deleted account returns 401', ghost.status === 401, `got ${ghost.status}`);

  // Malformed date filters must be a 400, never a 500.
  const badFrom = await api('GET', '/api/items?from=not-a-date');
  check('invalid from date returns 400', badFrom.status === 400, `got ${badFrom.status}`);

  const badTo = await api('GET', '/api/items?to=31-12-2026');
  check('invalid to date returns 400', badTo.status === 400, `got ${badTo.status}`);

  const dateRange = await api('GET', '/api/items?from=2026-11-10&to=2026-11-20');
  check(
    'valid date range filters results',
    dateRange.status === 200 && dateRange.body.data.items.every((i) => {
      const d = new Date(i.dateLostOrFound).toISOString().slice(0, 10);
      return d >= '2026-11-10' && d <= '2026-11-20';
    })
  );

  // A '%' in the keyword must be treated literally, not as a wildcard.
  const percentSearch = await api('GET', '/api/items?q=%25');
  check('percent sign in a search is literal', percentSearch.body?.data?.items?.length === 0, `got ${percentSearch.body?.data?.items?.length}`);

  // Page size is capped.
  const bigLimit = await api('GET', '/api/items?limit=999');
  check('limit above 50 is capped', bigLimit.body?.data?.pagination?.limit === 50);

  const zeroPage = await api('GET', '/api/items?page=0');
  check('page 0 falls back to page 1', zeroPage.body?.data?.pagination?.page === 1);

  const beyondEnd = await api('GET', '/api/items?page=99');
  check('page past the end returns an empty list', beyondEnd.body?.data?.items?.length === 0);

  // Profile update validation.
  const badProfile = await api('PATCH', '/api/auth/me', { token: studentToken, body: { name: 'A' } });
  check('profile update with a short name returns 400', badProfile.status === 400, `got ${badProfile.status}`);

  const emptyProfile = await api('PATCH', '/api/auth/me', { token: studentToken, body: { role: 'admin' } });
  check('profile update rejects fields outside the whitelist', emptyProfile.status === 400);

  const meAfter = await api('GET', '/api/auth/me', { token: studentToken });
  check('role cannot be escalated through the profile endpoint', meAfter.body?.data?.user?.role === 'user');

  // Logout requires a token and invalidates it.
  const logoutUser = await api('POST', '/api/auth/register', {
    body: { name: 'Logout Tester', email: 'logout@test.edu', password: 'Password@123' },
  });
  const logoutToken = logoutUser.body?.data?.token;
  check('logout account created', Boolean(logoutToken));

  const logoutNoToken = await api('POST', '/api/auth/logout');
  check('logout without a token returns 401', logoutNoToken.status === 401, `got ${logoutNoToken.status}`);

  const logout = await api('POST', '/api/auth/logout', { token: logoutToken });
  check('POST /api/auth/logout returns 200', logout.status === 200, `got ${logout.status}`);

  const afterLogout = await api('GET', '/api/auth/me', { token: logoutToken });
  check('the logged-out token stops working', afterLogout.status === 401, `got ${afterLogout.status}`);

  // Public listing still works with a broken token attached (optionalAuth).
  const optional = await api('GET', '/api/items', { token: 'garbage.token.value' });
  check('public listing ignores an invalid token', optional.status === 200);

  // CORS: an arbitrary origin must not be allowed in production.
  const corsRes = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example.com' } });
  check('cross-origin request without configuration is refused', !corsRes.headers.get('access-control-allow-origin'));

  // A crafted sort value must not reach the SQL builder.
  for (const evil of ['constructor', '__proto__', 'toString', 'i.created_at; drop table items']) {
    const res = await api('GET', `/api/items?sort=${encodeURIComponent(evil)}`);
    check(`sort=${evil} falls back to a safe order`, res.status === 200, `got ${res.status}`);
  }

  // Same-origin requests must be allowed even with no CORS_ORIGIN configured:
  // this is exactly what the browser sends when the deployed app calls its own API.
  const selfOrigin = new URL(base).origin;
  const sameOrigin = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: selfOrigin },
    body: JSON.stringify({ email: 'student@test.edu', password: 'Password@123' }),
  });
  check('same-origin POST is allowed', sameOrigin.status === 200, `got ${sameOrigin.status}`);
  check(
    'same-origin POST gets an access-control-allow-origin header',
    sameOrigin.headers.get('access-control-allow-origin') === selfOrigin
  );

  const preflight = await fetch(`${base}/api/items`, {
    method: 'OPTIONS',
    headers: { Origin: selfOrigin, 'Access-Control-Request-Method': 'POST' },
  });
  check('preflight from the app origin returns 204', preflight.status === 204, `got ${preflight.status}`);

  // Contact details are not published to anonymous visitors.
  const anonList = await api('GET', '/api/items');
  const anonOwner = anonList.body?.data?.items?.[0]?.owner || {};
  check('anonymous listings hide the owner email', anonOwner.email === undefined);
  check('anonymous listings hide the owner phone', anonOwner.phone === undefined);
  check('anonymous listings still show the owner name', typeof anonOwner.name === 'string');

  const authList = await api('GET', '/api/items', { token: studentToken });
  const authOwner = authList.body?.data?.items?.[0]?.owner || {};
  check('signed-in listings include the owner email', typeof authOwner.email === 'string');

  // Non-string values must be rejected, not coerced into "[object Object]".
  const objectTitle = await api('POST', '/api/items', {
    token: studentToken,
    body: { title: { evil: true }, description: 'This description is long enough to pass.', category: 'Other', location: 'Other', type: 'lost', dateLostOrFound: today },
  });
  check('an object as the title returns 400', objectTitle.status === 400, `got ${objectTitle.status}`);

  const arrayType = await api('POST', '/api/items', {
    token: studentToken,
    body: { title: 'Valid title here', description: 'This description is long enough to pass.', category: 'Other', location: 'Other', type: ['lost'], dateLostOrFound: today },
  });
  check('an array as the type returns 400', arrayType.status === 400, `got ${arrayType.status}`);

  // Profile field limits.
  const longDepartment = await api('PATCH', '/api/auth/me', { token: studentToken, body: { department: 'x'.repeat(120) } });
  check('an over-long department returns 400', longDepartment.status === 400, `got ${longDepartment.status}`);

  const badPhone = await api('PATCH', '/api/auth/me', { token: studentToken, body: { phone: 'not-a-phone' } });
  check('an invalid phone number returns 400', badPhone.status === 400, `got ${badPhone.status}`);

  // An empty file must not create an image row.
  const emptyForm = new FormData();
  emptyForm.append('title', 'Empty image listing');
  emptyForm.append('description', 'A listing whose image upload is an empty file.');
  emptyForm.append('category', 'Other');
  emptyForm.append('location', 'Other');
  emptyForm.append('type', 'lost');
  emptyForm.append('dateLostOrFound', today);
  emptyForm.append('image', new Blob([], { type: 'image/png' }), 'empty.png');
  const emptyImage = await api('POST', '/api/items', { token: studentToken, form: emptyForm });
  check('an empty image is rejected', emptyImage.status === 400, `got ${emptyImage.status}`);

  // A page number beyond the cap must not build a giant OFFSET.
  const hugePage = await api('GET', '/api/items?page=999999999');
  check('an absurd page number is clamped', hugePage.status === 200 && hugePage.body?.data?.pagination?.page === 1000, `got ${hugePage.body?.data?.pagination?.page}`);

  // ---------------------------------------------------------------------
  // 6d. Claims workflow
  // ---------------------------------------------------------------------
  section('6. Claims workflow');

  // A found item owned by the main student, claimed by others.
  const foundItem = await api('POST', '/api/items', {
    token: studentToken,
    body: {
      title: 'Found: Blue Umbrella',
      description: 'Blue folding umbrella found near the library entrance this morning.',
      category: 'Other',
      location: 'Central Library',
      type: 'found',
      dateLostOrFound: today,
    },
  });
  const foundItemId = foundItem.body?.data?.item?.id;
  check('a found item was created for the claim tests', foundItem.status === 201);

  const claimA = await api('POST', `/api/items/${foundItemId}/claims`, {
    token: otherToken,
    body: { message: 'This is my umbrella, it has a small tear on the handle.', proof: 'Photo on my phone' },
  });
  check('a claim can be submitted', claimA.status === 201, JSON.stringify(claimA.body));
  const claimAId = claimA.body?.data?.claim?.id;
  check('the claim records the claimant', claimA.body?.data?.claim?.claimant?.email === 'other@test.edu');
  check('a new claim starts pending', claimA.body?.data?.claim?.status === 'pending');

  const duplicateClaim = await api('POST', `/api/items/${foundItemId}/claims`, {
    token: otherToken,
    body: { message: 'This is my umbrella, it has a small tear on the handle.' },
  });
  check('a second claim on the same item returns 409', duplicateClaim.status === 409, `got ${duplicateClaim.status}`);

  const ownClaim = await api('POST', `/api/items/${foundItemId}/claims`, {
    token: studentToken,
    body: { message: 'Trying to claim my own listing, which must be refused.' },
  });
  check('claiming your own listing returns 400', ownClaim.status === 400, `got ${ownClaim.status}`);

  const shortClaim = await api('POST', `/api/items/${foundItemId}/claims`, {
    token: adminToken,
    body: { message: 'short' },
  });
  check('a too-short claim message returns 400', shortClaim.status === 400, `got ${shortClaim.status}`);

  const lostItem = await api('POST', '/api/items', {
    token: studentToken,
    body: {
      title: 'Lost: Green Notebook',
      description: 'Green spiral notebook lost somewhere in the academic block.',
      category: 'Books & Notes',
      location: 'Main Academic Block',
      type: 'lost',
      dateLostOrFound: today,
    },
  });
  const lostClaim = await api('POST', `/api/items/${lostItem.body?.data?.item?.id}/claims`, {
    token: otherToken,
    body: { message: 'I believe this notebook is mine, it has my name inside.' },
  });
  check('claiming a lost listing returns 400', lostClaim.status === 400, `got ${lostClaim.status}`);

  const missingItemClaim = await api('POST', '/api/items/00000000-0000-4000-8000-000000000000/claims', {
    token: otherToken,
    body: { message: 'Claiming an item that does not exist at all.' },
  });
  check('claiming a missing item returns 404', missingItemClaim.status === 404, `got ${missingItemClaim.status}`);

  const claimNoToken = await api('POST', `/api/items/${foundItemId}/claims`, {
    body: { message: 'Claiming without being signed in at all.' },
  });
  check('claiming without a token returns 401', claimNoToken.status === 401, `got ${claimNoToken.status}`);

  // A second claimant, so approval can be shown to reject the others.
  const claimB = await api('POST', `/api/items/${foundItemId}/claims`, {
    token: adminToken,
    body: { message: 'I think this umbrella is mine, I lost one just like it.' },
  });
  check('a second user can claim the same item', claimB.status === 201, `got ${claimB.status}`);
  const claimBId = claimB.body?.data?.claim?.id;

  const myClaims = await api('GET', '/api/claims/mine', { token: otherToken });
  check('GET /api/claims/mine returns my claim', myClaims.body?.data?.claims?.some((c) => c.id === claimAId));

  const received = await api('GET', '/api/claims/received', { token: studentToken });
  check('GET /api/claims/received shows claims on my listings', received.body?.data?.claims?.length >= 2);

  const receivedNoAuth = await api('GET', '/api/claims/received');
  check('GET /api/claims/received without a token returns 401', receivedNoAuth.status === 401);

  const reviewByStranger = await api('PATCH', `/api/claims/${claimAId}`, {
    token: otherToken,
    body: { status: 'approved' },
  });
  check('the claimant cannot approve their own claim', reviewByStranger.status === 403, `got ${reviewByStranger.status}`);

  const badReviewStatus = await api('PATCH', `/api/claims/${claimAId}`, {
    token: studentToken,
    body: { status: 'maybe' },
  });
  check('an invalid review status returns 400', badReviewStatus.status === 400, `got ${badReviewStatus.status}`);

  const approve = await api('PATCH', `/api/claims/${claimAId}`, {
    token: studentToken,
    body: { status: 'approved', reviewNote: 'Verified the tear on the handle' },
  });
  check('the item owner can approve a claim', approve.status === 200, JSON.stringify(approve.body));
  check('the claim becomes approved', approve.body?.data?.claim?.status === 'approved');

  const itemAfterApproval = await api('GET', `/api/items/${foundItemId}`);
  check('approving a claim marks the item as claimed', itemAfterApproval.body?.data?.item?.status === 'claimed');

  const claimBAfter = await api('GET', '/api/claims/received', { token: studentToken });
  const rejectedB = claimBAfter.body?.data?.claims?.find((c) => c.id === claimBId);
  check('the competing claim is rejected automatically', rejectedB?.status === 'rejected', rejectedB?.status);

  const approveAgain = await api('PATCH', `/api/claims/${claimAId}`, {
    token: studentToken,
    body: { status: 'rejected' },
  });
  check('an already reviewed claim cannot be reviewed again', approveAgain.status === 400, `got ${approveAgain.status}`);

  // ---------------------------------------------------------------------
  // 6e. Admin dashboard
  // ---------------------------------------------------------------------
  section('7. Admin dashboard');

  const adminStatsNoToken = await api('GET', '/api/admin/stats');
  check('admin stats without a token returns 401', adminStatsNoToken.status === 401);

  const adminStatsAsUser = await api('GET', '/api/admin/stats', { token: studentToken });
  check('admin stats as a normal user returns 403', adminStatsAsUser.status === 403, `got ${adminStatsAsUser.status}`);

  const adminStats = await api('GET', '/api/admin/stats', { token: adminToken });
  check('admin stats returns 200 for an admin', adminStats.status === 200, JSON.stringify(adminStats.body).slice(0, 120));
  const stats = adminStats.body?.data || {};
  check('stats include item totals', typeof stats.totals?.items === 'number');
  check('stats include a user count', typeof stats.totals?.users === 'number');
  check('stats include a pending claim count', typeof stats.totals?.pendingClaims === 'number');
  check('stats include a 14-day trend', Array.isArray(stats.trend) && stats.trend.length === 14);
  check('stats include the category breakdown', Array.isArray(stats.byCategory) && stats.byCategory.length > 0);
  check('stats include claims by status', Array.isArray(stats.claimsByStatus) && stats.claimsByStatus.length === 3);

  const adminItems = await api('GET', '/api/admin/items?limit=5', { token: adminToken });
  check('admin can list every item', adminItems.status === 200 && adminItems.body?.data?.pagination?.total > 0);

  const adminItemsFiltered = await api('GET', '/api/admin/items?status=claimed', { token: adminToken });
  check(
    'admin item filters work',
    adminItemsFiltered.body?.data?.items?.every((i) => i.status === 'claimed')
  );

  const adminClaims = await api('GET', '/api/admin/claims', { token: adminToken });
  check('admin can list every claim', adminClaims.status === 200 && adminClaims.body?.data?.total >= 2);

  const adminPending = await api('GET', '/api/admin/claims?status=pending', { token: adminToken });
  check('admin claim filters work', adminPending.body?.data?.claims?.every((c) => c.status === 'pending'));

  const adminStatus = await api('PATCH', `/api/admin/items/${foundItemId}`, {
    token: adminToken,
    body: { status: 'returned' },
  });
  check('admin can change a listing status', adminStatus.status === 200 && adminStatus.body?.data?.item?.status === 'returned');

  const adminBadStatus = await api('PATCH', `/api/admin/items/${foundItemId}`, {
    token: adminToken,
    body: { status: 'gone' },
  });
  check('admin status change validates the value', adminBadStatus.status === 400);

  const adminAsUser = await api('GET', '/api/admin/items', { token: studentToken });
  check('a normal user cannot read the admin item list', adminAsUser.status === 403);

  // ---------------------------------------------------------------------
  // 7. Miscellaneous
  // ---------------------------------------------------------------------
  section('6. Metadata and error handling');
  const meta = await api('GET', '/api/meta/options');
  check('GET /api/meta/options returns categories and locations', meta.body?.data?.categories?.length > 0 && meta.body?.data?.locations?.length > 0);

  const unknown = await api('GET', '/api/does-not-exist');
  check('unknown API route returns 404 JSON', unknown.status === 404 && unknown.body?.success === false);

  const malformed = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ not json',
  });
  check('malformed JSON returns 400', malformed.status === 400);

  console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
  server.close();
  await db.close().catch(() => {});
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('API test crashed:', err);
  process.exit(1);
});
