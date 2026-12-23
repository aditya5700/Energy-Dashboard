// Entry point for the background alert worker:  npm run worker
// Same code and database as the API, but a separate process, so it can be scaled, restarted or paused on its own.
const config = require('./src/config');
const { logger, errorFields } = require('./src/logger');
const { createPool, maskUrl } = require('./src/db/pool');
const { migrateWithRetry } = require('./src/db/migrate');
const { createStores } = require('./src/services/stores');
const { createWeatherProvider } = require('./src/services/weatherProvider');
const { createAlertWorker } = require('./src/worker');

async function main() {
  const pool = createPool(logger);
  await migrateWithRetry(pool).catch((err) => {
    throw new Error(`Cannot start: ${err.message || err.code} (database ${maskUrl(config.databaseUrl)})`);
  });

  const worker = createAlertWorker({
    stores: createStores(pool),
    provider: createWeatherProvider(),
    logger,
    intervalMs: config.alertIntervalMs,
  });
  worker.start();
  logger.info('alert worker started', { everyMinutes: Math.round(config.alertIntervalMs / 60000) });

  // Let a running check finish before exiting when Docker or the terminal asks us to stop.
  const shutdown = () => {
    worker.stop();
    pool.end().finally(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  logger.error('worker startup failed', errorFields(err));
  process.exit(1);
});
