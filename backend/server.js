const config = require('./src/config');
const { logger, errorFields } = require('./src/logger');
const { createApp } = require('./src/app');
const { createPool, maskUrl } = require('./src/db/pool');
const { migrateWithRetry } = require('./src/db/migrate');
const { createStores } = require('./src/services/stores');
const { bootstrap } = require('./src/bootstrap');

/**
 * Starts the API: connect to PostgreSQL, apply any pending migrations, make sure the first admin and demo
 * sites exist, then start listening. If the database cannot be reached it exits with a clear message.
 */
async function main() {
  if (config.jwtSecret === 'dev-only-secret-change-me') {
    logger.warn('using the default JWT secret; set JWT_SECRET for anything beyond a local demo');
  }

  const pool = createPool(logger);
  const applied = await migrateWithRetry(pool).catch((err) => {
    throw new Error(`Cannot start: ${err.message || err.code} (database ${maskUrl(config.databaseUrl)})`);
  });
  if (applied.length) logger.info('applied migrations', { migrations: applied });

  const stores = createStores(pool);
  await bootstrap({ stores, logger });

  createApp({ stores, logger }).listen(config.port, () => {
    logger.info('api listening', { port: config.port, version: config.version, url: `http://localhost:${config.port}` });
  });
}

main().catch((err) => {
  logger.error('startup failed', errorFields(err));
  process.exit(1);
});
