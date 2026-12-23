const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

let db, app, a, b, tokenA, tokenB, tokenViewerA;
test.before(async () => {
  db = await h.createTestDb();
  app = h.startApp({ stores: db.stores });
  a = await h.seedTenant(db.stores, 'alpha');
  b = await h.seedTenant(db.stores, 'beta');
  tokenA = (await h.login(app.base, a.adminName)).accessToken;
  tokenB = (await h.login(app.base, b.adminName)).accessToken;
  tokenViewerA = (await h.login(app.base, a.viewerName)).accessToken;
});
test.after(async () => {
  await app.close();
  await db.drop();
});

const ids = (list) => list.map((x) => x.id).sort();

test('each tenant lists only its own sites', async () => {
  const sa = await (await h.get(app.base, '/api/sites', tokenA)).json();
  const sb = await (await h.get(app.base, '/api/sites', tokenB)).json();
  assert.deepEqual(ids(sa), ids(a.sites));
  assert.deepEqual(ids(sb), ids(b.sites));
});

test("another tenant's site is 404 (not 403) for energy and alerts", async () => {
  const foreign = b.sites[0].id;
  assert.equal((await h.get(app.base, `/api/sites/${foreign}/energy?period=week`, tokenA)).status, 404);
  assert.equal((await h.get(app.base, `/api/sites/${foreign}/alerts?period=week`, tokenA)).status, 404);
  assert.equal((await h.get(app.base, `/api/sites/${a.sites[0].id}/energy?period=week`, tokenA)).status, 200);
  assert.equal((await h.get(app.base, '/api/sites/abc/energy?period=week', tokenA)).status, 404);
});

test('each tenant lists only its own users', async () => {
  const ua = await (await h.get(app.base, '/api/users', tokenA)).json();
  assert.deepEqual(ua.map((u) => u.username).sort(), [a.adminName, a.viewerName].sort());
});

test('a viewer cannot manage users', async () => {
  assert.equal((await h.get(app.base, '/api/users', tokenViewerA)).status, 403);
  const res = await h.post(app.base, '/api/users', tokenViewerA, { username: 'sneaky', password: h.PASSWORD, role: 'admin' });
  assert.equal(res.status, 403);
});

test('a new user lands in the caller\'s tenant even if the body names another tenant', async () => {
  const res = await h.post(app.base, '/api/users', tokenA, { username: 'newbie', password: h.PASSWORD, role: 'viewer', tenantId: b.tenant.id, tid: b.tenant.id });
  assert.equal(res.status, 201);
  const { rows } = await db.pool.query('SELECT tenant_id FROM users WHERE username = $1', ['newbie']);
  assert.equal(Number(rows[0].tenant_id), Number(a.tenant.id));
});

test('usernames are unique across tenants (409)', async () => {
  const res = await h.post(app.base, '/api/users', tokenB, { username: a.adminName, password: h.PASSWORD, role: 'viewer' });
  assert.equal(res.status, 409);
});

test('weak passwords and bad roles are rejected', async () => {
  assert.equal((await h.post(app.base, '/api/users', tokenA, { username: 'weak1', password: 'x', role: 'viewer' })).status, 400);
  assert.equal((await h.post(app.base, '/api/users', tokenA, { username: 'weak2', password: h.PASSWORD, role: 'superuser' })).status, 400);
});

test('a token signed for one tenant cannot be edited into another (signature check)', async () => {
  const [head, , sig] = tokenA.split('.');
  const forged = Buffer.from(JSON.stringify({ sub: a.adminName, uid: 1, tid: b.tenant.id, role: 'admin' })).toString('base64url');
  assert.equal((await h.get(app.base, '/api/sites', `${head}.${forged}.${sig}`)).status, 401);
});

test('migrations are idempotent', async () => {
  const { migrate } = require('../../src/db/migrate');
  await migrate(db.pool);
  const { rows } = await db.pool.query('SELECT count(*)::int AS n FROM schema_migrations');
  assert.equal(rows[0].n, 3);
});
