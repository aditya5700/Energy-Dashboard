const fs = require('node:fs/promises');
const path = require('node:path');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');
const LOCK_KEY = 727274; // arbitrary number; every instance uses the same one

/**
 * Applies any SQL files in db/migrations that have not run yet, in name order, each in its own transaction,
 * and records them in schema_migrations. Safe to call on every start.
 * A PostgreSQL advisory lock makes two API instances starting at the same time take turns instead of racing.
 * Returns the names of the migrations it applied.
 */
async function migrate(pool, dir = MIGRATIONS_DIR) {
  const client = await pool.connect();
  const applied = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
    );
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await fs.readFile(path.join(dir, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined);
    client.release();
  }
  return applied;
}

/**
 * The database may still be starting when the API boots, so retry a few times before giving up.
 * Returns the migrations applied. Throws the last error after the final attempt.
 */
async function migrateWithRetry(pool, { attempts = 10, delayMs = 1000 } = {}) {
  for (let i = 1; ; i++) {
    try {
      return await migrate(pool);
    } catch (err) {
      if (i >= attempts || /^Migration /.test(err.message)) throw err; // a broken migration will not fix itself
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { migrate, migrateWithRetry };
