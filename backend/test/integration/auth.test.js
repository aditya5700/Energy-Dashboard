const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness');

let db, app, seed;
test.before(async () => {
  db = await h.createTestDb();
  app = h.startApp({ stores: db.stores });
  seed = await h.seedTenant(db.stores, 'acme');
});
test.after(async () => {
  await app.close();
  await db.drop();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// REFRESH_REUSE_GRACE_MS is 300 in the test environment, so waiting 450ms is "outside the grace period".
const PAST_GRACE = 450;

test('login returns an access token and sets an httpOnly, strict, path-scoped refresh cookie; the body has no refresh token', async () => {
  const { res, body, setCookie } = await h.login(app.base, seed.adminName);
  assert.equal(res.status, 200);
  assert.ok(body.accessToken);
  assert.equal(body.refreshToken, undefined);
  assert.equal(body.user.tenant.name, 'acme Ltd');
  const cookie = setCookie.find((c) => c.startsWith('refresh_token='));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Path=\/api\/auth/);
});

test('wrong password and unknown user both return the same 401', async () => {
  const a = await h.login(app.base, seed.adminName, 'nope-nope-nope');
  const b = await h.login(app.base, 'ghost', 'nope-nope-nope');
  assert.equal(a.res.status, 401);
  assert.equal(b.res.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test('API rejects missing, garbage and wrong-algorithm tokens', async () => {
  assert.equal((await h.get(app.base, '/api/sites')).status, 401);
  assert.equal((await h.get(app.base, '/api/sites', 'garbage')).status, 401);
  const none = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url') + '.' + Buffer.from(`{"sub":"x","uid":1,"tid":${seed.tenant.id},"role":"admin"}`).toString('base64url') + '.';
  assert.equal((await h.get(app.base, '/api/sites', none)).status, 401);
});

test('refresh without the CSRF header is rejected, with it succeeds and rotates the cookie', async () => {
  const { cookie } = await h.login(app.base, seed.adminName);
  assert.equal((await h.refresh(app.base, cookie, {})).status, 403);
  assert.equal((await h.refresh(app.base, cookie, { 'x-requested-with': 'wrong' })).status, 403);
  const ok = await h.refresh(app.base, cookie);
  assert.equal(ok.status, 200);
  const next = ok.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('refresh_token=') && c.length > 14);
  assert.ok(next && next !== cookie, 'a new refresh token is issued');
  assert.ok((await ok.json()).accessToken);
});

test('replaying a used token inside the grace period gives 401 but keeps the session alive', async () => {
  const { cookie: t0 } = await h.login(app.base, seed.adminName);
  const first = await h.refresh(app.base, t0);
  const t1 = first.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.length > 14);
  assert.equal((await h.refresh(app.base, t0)).status, 401); // e.g. two tabs racing
  assert.equal((await h.refresh(app.base, t1)).status, 200); // the legitimate session survives
});

test('replaying a used token after the grace period revokes the whole family (theft detection)', async () => {
  const { cookie: t0 } = await h.login(app.base, seed.adminName);
  const first = await h.refresh(app.base, t0);
  const t1 = first.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.length > 14);
  await sleep(PAST_GRACE);
  assert.equal((await h.refresh(app.base, t0)).status, 401); // attacker replays the stolen token
  const { rows } = await db.pool.query('SELECT count(*)::int AS n FROM refresh_tokens WHERE revoked_at IS NOT NULL');
  assert.ok(rows[0].n >= 1, 'family revoked');
  assert.equal((await h.refresh(app.base, t1)).status, 401); // the victim must sign in again
});

test('logout revokes the session and the cookie no longer works', async () => {
  const { cookie } = await h.login(app.base, seed.adminName);
  const res = await fetch(`${app.base}/api/auth/logout`, { method: 'POST', headers: { ...h.xhr, cookie } });
  assert.equal(res.status, 204);
  assert.equal((await h.refresh(app.base, cookie)).status, 401);
});

test('an expired refresh token is rejected', async () => {
  const { cookie } = await h.login(app.base, seed.adminName);
  await db.pool.query("UPDATE refresh_tokens SET expires_at = now() - interval '1 minute'");
  assert.equal((await h.refresh(app.base, cookie)).status, 401);
});
