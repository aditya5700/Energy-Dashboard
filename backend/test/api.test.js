const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { seededUsers } = require('./helpers');

// A stand-in for the weather provider so these tests never touch the network.
function fakeProvider({ up = true, snapshot = true } = {}) {
  return {
    state: { lastSource: 'live' },
    async getDaily(_site, start, end) {
      if (!up) throw new Error('offline');
      const rows = [];
      for (let d = new Date(`${start}T00:00:00Z`); d <= new Date(`${end}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
        rows.push({ date: d.toISOString().slice(0, 10), radiationMj: 18, tempC: 30 });
      }
      return { rows, source: 'live', fetchedAt: new Date().toISOString() };
    },
    async ping() {
      return up ? { ok: true, latencyMs: 12 } : { ok: false, latencyMs: 5, error: 'offline' };
    },
    async snapshotInfo() {
      return snapshot ? { available: true, generatedAt: '2026-01-01T00:00:00Z' } : { available: false };
    },
  };
}

async function withServer(provider, run, userOptions) {
  const server = createApp({ provider, users: await seededUsers(userOptions) }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base);
  } finally {
    server.close();
  }
}

async function login(base, username = 'admin', password = 'admin-pass-1') {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  return (await res.json()).token;
}

test('health is ok when the upstream is reachable', () =>
  withServer(fakeProvider(), async (base) => {
    const res = await fetch(`${base}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.checks.weatherApi.status, 'up');
  }));

test('health is degraded but 200 when upstream is down and a snapshot exists', () =>
  withServer(fakeProvider({ up: false }), async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'degraded');
  }));

test('health is 503 when upstream is down and there is no snapshot', () =>
  withServer(fakeProvider({ up: false, snapshot: false }), async (base) => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).status, 'down');
  }));

test('data routes need a token', () =>
  withServer(fakeProvider(), async (base) => {
    assert.equal((await fetch(`${base}/api/sites`)).status, 401);
    assert.equal((await fetch(`${base}/api/sites`, { headers: { authorization: 'Bearer nope' } })).status, 401);
  }));

test('login rejects wrong credentials and bad bodies', () =>
  withServer(fakeProvider(), async (base) => {
    const post = (body) =>
      fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await post({ username: 'admin', password: 'wrong' })).status, 401);
    assert.equal((await post({ username: 'admin' })).status, 400);
  }));

test('energy endpoint returns a series and a summary', () =>
  withServer(fakeProvider(), async (base) => {
    const token = await login(base);
    const res = await fetch(`${base}/api/sites/site-1/energy?period=week`, { headers: { authorization: `Bearer ${token}` } });
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.series.length, 7);
    assert.equal(body.summary.days, 7);
    assert.ok(body.summary.average.generationKwh > 0);
    assert.equal(body.meta.source, 'live');
  }));

test('year view is aggregated by month', () =>
  withServer(fakeProvider(), async (base) => {
    const token = await login(base);
    const res = await fetch(`${base}/api/sites/site-2/energy?period=year&year=2025`, { headers: { authorization: `Bearer ${token}` } });
    const body = await res.json();
    assert.equal(body.granularity, 'month');
    assert.equal(body.series.length, 12);
    assert.equal(body.summary.days, 365);
  }));

test('validation errors are 400, unknown sites 404, upstream outage 503', async () => {
  await withServer(fakeProvider(), async (base) => {
    const h = { headers: { authorization: `Bearer ${await login(base)}` } };
    assert.equal((await fetch(`${base}/api/sites/site-1/energy?period=month&month=bad`, h)).status, 400);
    assert.equal((await fetch(`${base}/api/sites/nope/energy`, h)).status, 404);
    assert.equal((await fetch(`${base}/api/alerts?siteId=site-1&threshold=-4`, h)).status, 400);
    assert.equal((await fetch(`${base}/api/alerts`, h)).status, 400);
  });
  await withServer(fakeProvider({ up: false }), async (base) => {
    const h = { headers: { authorization: `Bearer ${await login(base)}` } };
    assert.equal((await fetch(`${base}/api/sites/site-1/energy`, h)).status, 503);
  });
});

test('alerts respond to the threshold', () =>
  withServer(fakeProvider(), async (base) => {
    const h = { headers: { authorization: `Bearer ${await login(base)}` } };
    const low = await (await fetch(`${base}/api/alerts?siteId=site-1&threshold=1&period=week`, h)).json();
    const high = await (await fetch(`${base}/api/alerts?siteId=site-1&threshold=9999&period=week`, h)).json();
    assert.equal(low.count, 7);
    assert.equal(high.count, 0);
  }));

test('health reports the database and degrades when it is down', async () => {
  await withServer(fakeProvider(), async (base) => {
    const body = await (await fetch(`${base}/api/health`)).json();
    assert.equal(body.status, 'ok');
    assert.equal(body.checks.database.status, 'up');
  });
  await withServer(fakeProvider(), async (base) => {
    const body = await (await fetch(`${base}/api/health`)).json();
    assert.equal(body.status, 'degraded');
    assert.equal(body.checks.database.status, 'down');
  }, { up: false });
});

test('login returns the role, and an unknown user looks the same as a wrong password', () =>
  withServer(fakeProvider(), async (base) => {
    const post = (body) =>
      fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const ok = await (await post({ username: 'viewer', password: 'viewer-pass-1' })).json();
    assert.equal(ok.user.role, 'viewer');
    const unknown = await post({ username: 'nobody', password: 'viewer-pass-1' });
    const wrong = await post({ username: 'viewer', password: 'nope-nope-1' });
    assert.equal(unknown.status, 401);
    assert.equal(wrong.status, 401);
    assert.deepEqual(await unknown.json(), await wrong.json());
  }));

test('admins can add and list users; viewers cannot', () =>
  withServer(fakeProvider(), async (base) => {
    const admin = { authorization: `Bearer ${await login(base)}`, 'content-type': 'application/json' };
    const viewer = { authorization: `Bearer ${await login(base, 'viewer', 'viewer-pass-1')}`, 'content-type': 'application/json' };
    const create = (headers, body) => fetch(`${base}/api/users`, { method: 'POST', headers, body: JSON.stringify(body) });

    const made = await create(admin, { username: 'Priya.S', password: 'long-enough-1', role: 'viewer' });
    assert.equal(made.status, 201);
    const user = await made.json();
    assert.equal(user.username, 'priya.s');
    assert.equal(user.passwordHash, undefined);
    assert.equal(user.password_hash, undefined);

    assert.equal((await create(admin, { username: 'priya.s', password: 'long-enough-1', role: 'viewer' })).status, 409);
    assert.equal((await create(admin, { username: 'x', password: 'long-enough-1', role: 'viewer' })).status, 400);
    assert.equal((await create(admin, { username: 'newuser', password: 'short', role: 'viewer' })).status, 400);
    assert.equal((await create(admin, { username: 'newuser', password: 'long-enough-1', role: 'root' })).status, 400);

    assert.equal((await create(viewer, { username: 'sneaky', password: 'long-enough-1', role: 'admin' })).status, 403);
    assert.equal((await fetch(`${base}/api/users`, { headers: viewer })).status, 403);

    const list = await (await fetch(`${base}/api/users`, { headers: admin })).json();
    assert.deepEqual(list.map((u) => u.username), ['admin', 'viewer', 'priya.s']);

    // the new user can sign in with the password that was set
    assert.ok(await login(base, 'priya.s', 'long-enough-1'));
  }));

test('liveness endpoint answers without touching any dependency', () =>
  withServer(fakeProvider({ up: false }), async (base) => {
    const res = await fetch(`${base}/api/health/live`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  }, { up: false }));
