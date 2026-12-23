const express = require('express');
const config = require('../config');

const PROBE_TTL_MS = 30 * 1000;

/** Health endpoints. Public (no login) so monitors and the login screen can use them. `ping` checks the database. */
module.exports = function healthRouter(provider, ping) {
  const router = express.Router();
  let probe = null; // { at, weather, database }: remembered for 30 s so UI polling does not hammer Open-Meteo

  /** Checks the weather service and the database in parallel, reusing a result younger than 30 seconds. */
  async function probes() {
    if (!probe || Date.now() - probe.at > PROBE_TTL_MS) {
      const [weather, database] = await Promise.all([provider.ping(), ping()]);
      probe = { at: Date.now(), weather, database };
    }
    return probe;
  }

  /** GET /api/health/live: liveness only (is the process up?). No dependencies, so it is always cheap. For container orchestrators. */
  router.get('/live', (_req, res) => res.json({ status: 'ok' }));

  /**
   * GET /api/health: readiness (can we serve data and sign people in?).
   *   ok       everything works
   *   degraded something is down but the app still works (saved weather snapshot, or signed-in sessions without the database)
   *   down     cannot serve data (HTTP 503)
   */
  router.get('/', async (_req, res) => {
    const [p, snapshot] = await Promise.all([probes(), provider.snapshotInfo()]);
    const checkedAt = new Date(p.at).toISOString();
    const canServe = p.weather.ok || snapshot.available;
    const status = !canServe ? 'down' : p.weather.ok && p.database.ok ? 'ok' : 'degraded';

    res.status(canServe ? 200 : 503).json({
      status,
      version: config.version,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        weatherApi: { status: p.weather.ok ? 'up' : 'down', latencyMs: p.weather.latencyMs, checkedAt, error: p.weather.error },
        database: { status: p.database.ok ? 'up' : 'down', latencyMs: p.database.latencyMs, checkedAt, error: p.database.error },
        snapshot,
        lastDataSource: provider.state.lastSource,
      },
    });
  });

  return router;
};
