const { Pool } = require('pg');
const config = require('../config');
const { errorFields } = require('../logger');

/** Creates the connection pool (max 5 connections). `url` defaults to DATABASE_URL. */
function createPool(logger, url = config.databaseUrl) {
  const pool = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 3000 });
  // An idle connection dropping (database restart) must not crash the API; the health check reports it instead.
  pool.on('error', (err) => logger.error('database connection error', errorFields(err)));
  return pool;
}

/** The connection string with the password masked, safe to print. */
const maskUrl = (url) => url.replace(/:[^:@/]*@/, ':***@');

module.exports = { createPool, maskUrl };
