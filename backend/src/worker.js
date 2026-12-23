const { evaluateSites } = require('./services/alertService');

// Arbitrary but fixed number that identifies "the alert worker" to PostgreSQL's advisory lock.
const ALERT_LOCK_KEY = 7001;

/**
 * The background alert job. `runOnce()` checks every site of every tenant; `start()` runs it now and then
 * every `intervalMs`. If a second worker is started (or a run takes longer than the interval) the advisory lock
 * makes the extra run skip instead of overlapping. Stop it with stop().
 */
function createAlertWorker({ stores, provider, logger, intervalMs }) {
  let timer = null;

  /** One full pass over all tenants. Returns the summary, or null if another worker already holds the lock. */
  async function runOnce(now) {
    const outcome = await stores.locks.runExclusive(ALERT_LOCK_KEY, async () => {
      const started = Date.now();
      const sites = await stores.sites.listAll();
      const summary = await evaluateSites({ provider, stores, logger, sites, now });
      logger.info('alert check finished', { ...summary, ms: Date.now() - started });
      return summary;
    });
    if (!outcome.ran) {
      logger.info('alert check skipped, another worker holds the lock');
      return null;
    }
    return outcome.value;
  }

  /** Runs once immediately, then on a timer. A failed run is logged and the timer keeps going. */
  function start() {
    const tick = () => runOnce().catch((err) => logger.error('alert check crashed', { err: err.message }));
    tick();
    timer = setInterval(tick, intervalMs);
    timer.unref?.();
  }

  /** Stops the timer. */
  function stop() {
    clearInterval(timer);
    timer = null;
  }

  return { runOnce, start, stop };
}

module.exports = { createAlertWorker, ALERT_LOCK_KEY };
