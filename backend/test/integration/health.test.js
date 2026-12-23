const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

let db;
test.before(async () => { db = await h.createTestDb(); });
test.after(async () => { await db.drop(); });

test('live probe is always ok and does not depend on anything', async () => {
  const app = h.startApp({ stores: db.stores, provider: h.fakeProvider({ up: false }) });
  const res = await fetch(`${app.base}/api/health/live`);
  assert.equal(res.status, 200);
  await app.close();
});

test('health is ok when database and weather work', async () => {
  const app = h.startApp({ stores: db.stores });
  const body = await (await fetch(`${app.base}/api/health`)).json();
  assert.equal(body.status, 'ok');
  await app.close();
});

test('health is degraded (not down) when weather is out but a snapshot exists', async () => {
  const app = h.startApp({ stores: db.stores, provider: h.fakeProvider({ up: false }) });
  const body = await (await fetch(`${app.base}/api/health`)).json();
  assert.equal(body.status, 'degraded');
  await app.close();
});

test('health is down (503) only when weather is out and there is no snapshot; /live still answers', async () => {
  const app = h.startApp({ stores: db.stores, provider: h.fakeProvider({ up: false, snapshot: false }) });
  assert.equal((await fetch(`${app.base}/api/health`)).status, 503);
  assert.equal((await fetch(`${app.base}/api/health/live`)).status, 200);
  await app.close();
});

test('health is degraded (still 200) when the database is unreachable but weather works', async () => {
  const stores = { ...db.stores, ping: async () => ({ ok: false, latencyMs: 1, error: 'refused' }) };
  const app = h.startApp({ stores });
  const res = await fetch(`${app.base}/api/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'degraded');
  await app.close();
});

test('every response carries a request id, and an incoming one is kept', async () => {
  const app = h.startApp({ stores: db.stores });
  const res = await fetch(`${app.base}/api/health/live`, { headers: { 'x-request-id': 'abc-12345' } });
  assert.equal(res.headers.get('x-request-id'), 'abc-12345');
  assert.ok((await fetch(`${app.base}/api/health/live`)).headers.get('x-request-id'));
  await app.close();
});
