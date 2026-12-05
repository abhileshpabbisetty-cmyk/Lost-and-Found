'use strict';

/**
 * Smoke test - runs the Express app without a database and checks the routes
 * that must work regardless of database state: health, static pages, request
 * validation, authentication guards and 404 handling.
 *
 *   npm run smoke
 *
 * Routes that need real data are covered by the Postman collection.
 */

const app = require('../src/app');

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

async function main() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const call = (path, options = {}) =>
    fetch(base + path, { redirect: 'manual', ...options }).then(async (res) => ({
      status: res.status,
      type: res.headers.get('content-type') || '',
      body: (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text(),
      headers: res.headers,
    }));

  console.log('\n1. Service and static frontend');
  const health = await call('/api/health');
  check('GET /api/health returns 200', health.status === 200, `got ${health.status}`);
  check('health payload says success', health.body.success === true);

  for (const page of ['/', '/index.html', '/browse.html', '/login.html', '/register.html', '/report.html', '/dashboard.html', '/item.html']) {
    const res = await call(page);
    check(`GET ${page} serves HTML`, res.status === 200 && res.type.includes('text/html'), `got ${res.status}`);
  }

  const css = await call('/css/styles.css');
  check('GET /css/styles.css serves CSS', css.status === 200 && css.type.includes('text/css'));
  const js = await call('/js/api.js');
  check('GET /js/api.js serves JavaScript', js.status === 200 && js.type.includes('javascript'));

  console.log('\n2. Security headers');
  check('X-Content-Type-Options header present', health.headers.get('x-content-type-options') === 'nosniff');
  check('Content-Security-Policy header present', Boolean(health.headers.get('content-security-policy')));

  console.log('\n3. Input validation (rejected before any database call)');
  const badRegister = await call('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'A', email: 'not-an-email', password: '123' }),
  });
  check('POST /api/auth/register with bad data returns 400', badRegister.status === 400, `got ${badRegister.status}`);
  check('validation response lists the fields', Boolean(badRegister.body.errors && badRegister.body.errors.email));

  const badLogin = await call('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'nope', password: '' }),
  });
  check('POST /api/auth/login with bad data returns 400', badLogin.status === 400, `got ${badLogin.status}`);

  const malformed = await call('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{ this is not json',
  });
  check('Malformed JSON returns 400', malformed.status === 400, `got ${malformed.status}`);

  console.log('\n4. Authentication and authorization guards');
  const noToken = await call('/api/items/mine');
  check('GET /api/items/mine without a token returns 401', noToken.status === 401, `got ${noToken.status}`);

  const badToken = await call('/api/items/mine', { headers: { Authorization: 'Bearer not.a.real.token' } });
  check('GET /api/items/mine with an invalid token returns 401', badToken.status === 401, `got ${badToken.status}`);

  const createNoToken = await call('/api/items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Test item' }),
  });
  check('POST /api/items without a token returns 401', createNoToken.status === 401, `got ${createNoToken.status}`);

  const deleteNoToken = await call('/api/items/00000000-0000-4000-8000-000000000000', { method: 'DELETE' });
  check('DELETE /api/items/:id without a token returns 401', deleteNoToken.status === 401, `got ${deleteNoToken.status}`);

  console.log('\n5. 404 handling');
  const unknownApi = await call('/api/does-not-exist');
  check('Unknown API route returns 404 JSON', unknownApi.status === 404 && unknownApi.type.includes('json'), `got ${unknownApi.status}`);

  console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
  server.close();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Smoke test crashed:', err);
  process.exit(1);
});
