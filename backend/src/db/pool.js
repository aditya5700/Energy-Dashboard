const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');
const config = require('../config');

function createPool() {
  const pool = new Pool({ connectionString: config.databaseUrl, max: 5, connectionTimeoutMillis: 3000 });
  // An idle connection dropping (database restart) must not crash the API; the health check reports it instead.
  pool.on('error', (err) => console.error('Database connection error:', err.message));
  return pool;
}

/** Creates tables if they are missing. Safe to run on every start. */
async function migrate(pool) {
  const sql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

/** The database may still be starting, so try a few times before giving up. */
async function waitForDatabase(pool, attempts = 10, delayMs = 1000) {
  for (let i = 1; ; i++) {
    try {
      await migrate(pool);
      return;
    } catch (err) {
      if (i >= attempts) throw new Error(`Cannot reach the database at ${config.databaseUrl.replace(/:[^:@/]*@/, ':***@')}: ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { createPool, migrate, waitForDatabase };
