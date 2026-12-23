// Runs the whole backend test suite. Unit tests need nothing; integration tests need a real PostgreSQL.
//  - If TEST_ADMIN_URL is set (for example in CI, with a Postgres service container), that server is used.
//  - Otherwise a throwaway embedded Postgres is started on a free port and removed afterwards.
// Each integration test file creates its own empty database, so files cannot interfere with each other.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');

/** Asks the OS for a free TCP port, so a leftover server from an earlier run can never block this one. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', reject);
  });
}

/** Starts a temporary embedded Postgres and returns its connection URL and a stop function. */
async function startEmbedded() {
  const EmbeddedPostgres = require('embedded-postgres').default;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'energy-test-pg-'));
  const port = await freePort();
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port, persistent: false, onLog: () => {}, onError: () => {} });
  await pg.initialise();
  await pg.start();
  return {
    url: `postgres://postgres:postgres@localhost:${port}/postgres`,
    stop: async () => {
      // On Windows the library's own cleanup can hit EBUSY after the server has stopped; that must not fail the run.
      try { await pg.stop(); } catch { /* server is already down */ }
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows may still hold a file; the OS temp folder is cleaned later */ }
    },
  };
}

/** Runs `node --test` on the given paths with the environment the tests expect. Resolves to the exit code. */
function runTests(paths, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--test', ...paths], { stdio: 'inherit', env: { ...process.env, ...env } });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

(async () => {
  const unitOnly = process.argv.includes('--unit');
  const env = { LOG_LEVEL: 'silent', REFRESH_REUSE_GRACE_MS: '300', NODE_ENV: 'test' };
  if (unitOnly) return process.exit(await runTests(['test/unit/*.test.js'], env));

  const external = process.env.TEST_ADMIN_URL;
  const embedded = external ? null : await startEmbedded();
  let code = 1;
  try {
    code = await runTests(['test/unit/*.test.js', 'test/integration/*.test.js'], { ...env, TEST_ADMIN_URL: external || embedded.url });
  } finally {
    if (embedded) await embedded.stop();
  }
  process.exit(code);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
