const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');
const config = require('../config');

/** Creates the connection pool (max 5 connections). */
function createPool() {
  const pool = new Pool({ connectionString: config.databaseUrl, max: 5, connectionTimeoutMillis: 3000 });
  // An idle connection dropping (database restart) must not crash the API; the health check reports it instead.
  pool.on('error', (err) => console.error('Database connection error:', err.message));
  return pool;
}

/** Runs schema.sql, which only creates tables that are missing, so it is safe on every start. */
async function migrate(pool) {
  const sql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

/**
 * The database may still be starting when the API boots, so retry the migration a few times.
 * After the last attempt it throws a clear message with the password masked.
 */
async function waitForDatabase(pool, attempts = 10, delayMs = 1000) {
  for (let i = 1; ; i++) {
    try {
      await migrate(pool);
      return;
    } catch (err) {
      if (i >= attempts) {
        const target = config.databaseUrl.replace(/:[^:@/]*@/, ':***@');
        throw new Error(`Cannot reach the database at ${target}: ${err.message || err.code}`);
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { createPool, waitForDatabase };
