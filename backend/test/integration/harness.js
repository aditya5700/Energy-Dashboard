// Shared helpers for integration tests: a throwaway database per test file, a running app, and a fake weather source.
const crypto = require('node:crypto');
const { Pool } = require('pg');
const { createLogger } = require('../../src/logger');
const { createPool } = require('../../src/db/pool');
const { migrate } = require('../../src/db/migrate');
const { createStores } = require('../../src/services/stores');
const { createApp } = require('../../src/app');
const { hashPassword } = require('../../src/services/passwords');

const silent = createLogger({ level: 'silent' });
const PASSWORD = 'password-1234';

/** Creates a new empty database on the test server, migrates it, and returns its pool, stores and a drop() cleanup. */
async function createTestDb() {
  const adminUrl = process.env.TEST_ADMIN_URL;
  if (!adminUrl) throw new Error('TEST_ADMIN_URL is not set. Run the tests with `npm test`.');
  const name = `t_${crypto.randomBytes(6).toString('hex')}`;

  const admin = new Pool({ connectionString: adminUrl });
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = createPool(silent, url.toString());
  await migrate(pool);

  return {
    pool,
    stores: createStores(pool),
    url: url.toString(),
    async drop() {
      await pool.end();
      const cleaner = new Pool({ connectionString: adminUrl });
      await cleaner.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await cleaner.end();
    },
  };
}

/** A stand-in for the weather provider: 18 MJ/m2 and 30 C every day, with no network. `up: false` simulates an outage. */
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

/** Starts the real Express app on a random port. Returns the base URL and a close() function. */
function startApp({ stores, provider = fakeProvider(), logger = silent }) {
  const server = createApp({ stores, provider, logger }).listen(0);
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}

/** Creates a tenant with an admin, a viewer and two sites. Returns ids and the usernames. */
async function seedTenant(stores, slug) {
  const tenant = await stores.tenants.create({ slug, name: `${slug} Ltd` });
  const passwordHash = await hashPassword(PASSWORD);
  const admin = await stores.users.create({ tenantId: tenant.id, username: `${slug}-admin`, passwordHash, role: 'admin' });
  const viewer = await stores.users.create({ tenantId: tenant.id, username: `${slug}-viewer`, passwordHash, role: 'viewer' });
  const sites = [];
  for (const n of [1, 2]) {
    sites.push(await stores.sites.create(tenant.id, {
      name: `${slug} site ${n}`, city: 'Pune', latitude: 18.52, longitude: 73.86, kwp: 10, baseLoadKwh: 30, coolingKwhPerDegC: 1, alertThresholdKwh: 1000,
    }));
  }
  return { tenant, admin, viewer, sites, adminName: admin.username, viewerName: viewer.username };
}

const json = { 'content-type': 'application/json' };
const xhr = { 'x-requested-with': 'energy-dashboard' };

/** Signs in through the API. Returns the access token, the refresh cookie as "name=value", and the raw response. */
async function login(base, username, password = PASSWORD) {
  const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ username, password }) });
  const body = await res.json().catch(() => ({}));
  const setCookie = res.headers.getSetCookie?.() ?? [];
  const cookie = setCookie.map((c) => c.split(';')[0]).find((c) => c.startsWith('refresh_token=') && c.length > 'refresh_token='.length);
  return { res, body, setCookie, accessToken: body.accessToken, cookie };
}

/** Calls the refresh endpoint with a given cookie. */
const refresh = (base, cookie, headers = xhr) => fetch(`${base}/api/auth/refresh`, { method: 'POST', headers: { ...headers, ...(cookie ? { cookie } : {}) } });

/** GET with a bearer token. */
const get = (base, path, token) => fetch(`${base}${path}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });

/** POST JSON with a bearer token. */
const post = (base, path, token, body) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { ...json, authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

module.exports = { createTestDb, fakeProvider, startApp, seedTenant, login, refresh, get, post, json, xhr, PASSWORD, silent };
