const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');
const { createAlertWorker } = require('../../src/worker');

// The fake weather gives every day 18 MJ/m2 and 30 C, so daily consumption is roughly 35-40 kWh (base load, cooling and a little
// deterministic noise). The tests use thresholds far from that range (1000 = never exceeded, 5 = always exceeded), so they do not
// depend on the exact numbers.
let db, app, a, b, tokenA, tokenViewerA, tokenB, provider;
test.before(async () => {
  db = await h.createTestDb();
  provider = h.fakeProvider();
  app = h.startApp({ stores: db.stores, provider });
  a = await h.seedTenant(db.stores, 'alpha');
  b = await h.seedTenant(db.stores, 'beta');
  tokenA = (await h.login(app.base, a.adminName)).accessToken;
  tokenViewerA = (await h.login(app.base, a.viewerName)).accessToken;
  tokenB = (await h.login(app.base, b.adminName)).accessToken;
});
test.after(async () => {
  await app.close();
  await db.drop();
});

const patch = (token, siteId, body) =>
  fetch(`${app.base}/api/sites/${siteId}`, { method: 'PATCH', headers: { ...h.json, authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
const run = (token) => fetch(`${app.base}/api/alerts/run`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
const events = async (token) => (await h.get(app.base, '/api/alerts/events', token)).json();
const count = async () => (await db.pool.query('SELECT count(*)::int AS n FROM alert_events')).rows[0].n;

test('threshold is above every day, so a check raises nothing', async () => {
  const res = await run(tokenA); // seeded threshold is 1000 kWh/day
  assert.equal(res.status, 200);
  assert.equal((await res.json()).created, 0);
  assert.equal(await count(), 0);
});

test('a viewer cannot change a threshold or run the check', async () => {
  assert.equal((await patch(tokenViewerA, a.sites[0].id, { alertThresholdKwh: 10 })).status, 403);
  assert.equal((await run(tokenViewerA)).status, 403);
});

test('threshold edits are validated and tenant-scoped', async () => {
  assert.equal((await patch(tokenA, a.sites[0].id, { alertThresholdKwh: -5 })).status, 400);
  assert.equal((await patch(tokenA, a.sites[0].id, { alertThresholdKwh: 'lots' })).status, 400);
  assert.equal((await patch(tokenB, a.sites[0].id, { alertThresholdKwh: 10 })).status, 404); // other tenant's site
  const ok = await patch(tokenA, a.sites[0].id, { alertThresholdKwh: 5 });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).defaultThresholdKwh, 5);
});

test('after lowering a threshold, "run check now" records alerts for that site only, once per day', async () => {
  const first = await (await run(tokenA)).json();
  assert.equal(first.created, 7); // all 7 days of the last week are above 5
  const list = await events(tokenA);
  assert.equal(list.events.length, 7);
  assert.equal(list.events[0].siteId, a.sites[0].id);
  assert.equal(list.events[0].thresholdKwh, 5);
  assert.ok(['warning', 'critical'].includes(list.events[0].severity));

  const second = await (await run(tokenA)).json(); // same data again: nothing new
  assert.equal(second.created, 0);
  assert.equal(await count(), 7);
});

test('severity is critical above 125% of the threshold', async () => {
  const list = await events(tokenA);
  const e = list.events[0];
  assert.equal(e.severity, e.consumptionKwh > e.thresholdKwh * 1.25 ? 'critical' : 'warning');
  assert.equal(e.severity, 'critical'); // about 36 kWh against a threshold of 5
});

test('unread counts are per user, and opening the panel clears only that user\'s count', async () => {
  assert.equal((await events(tokenA)).unreadCount, 7);
  assert.equal((await events(tokenViewerA)).unreadCount, 7);
  assert.equal((await h.post(app.base, '/api/alerts/events/seen', tokenA, {})).status, 204);
  assert.equal((await events(tokenA)).unreadCount, 0);
  assert.equal((await events(tokenViewerA)).unreadCount, 7); // the viewer has not looked yet
});

test('another tenant sees none of these alerts', async () => {
  const list = await events(tokenB);
  assert.equal(list.events.length, 0);
  assert.equal(list.unreadCount, 0);
});

test('the worker checks every tenant, and a second worker is locked out while one is running', async () => {
  await patch(tokenB, b.sites[1].id, { alertThresholdKwh: 5 });
  const logs = [];
  const logger = { info: (m, f) => logs.push([m, f]), warn: () => {}, error: () => {} };
  const worker = createAlertWorker({ stores: db.stores, provider, logger, intervalMs: 1e9 });

  const summary = await worker.runOnce();
  assert.equal(summary.sites, 4);
  assert.equal(summary.failed, 0);
  assert.equal(summary.created, 7); // tenant beta's site 2 is new; alpha's alerts already exist
  assert.equal((await events(tokenB)).events.length, 7);

  // Hold the lock from another connection to simulate a second worker already running.
  let release;
  const held = db.stores.locks.runExclusive(7001, () => new Promise((resolve) => (release = resolve)));
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(await worker.runOnce(), null);
  release();
  await held;
});

test('one site failing does not stop the others', async () => {
  const { evaluateSites } = require('../../src/services/alertService');
  const flaky = {
    ...provider,
    async getDaily(site, ...rest) {
      if (site.id === a.sites[0].id) throw new Error('boom');
      return provider.getDaily(site, ...rest);
    },
  };
  const sites = await db.stores.sites.listAll();
  const logger = { info() {}, warn() {}, error() {} };
  const summary = await evaluateSites({ provider: flaky, stores: db.stores, logger, sites });
  assert.equal(summary.failed, 1);
  assert.equal(summary.checked, sites.length - 1);
});
