const express = require('express');
const config = require('../config');

const PROBE_TTL_MS = 30 * 1000;

module.exports = function healthRouter(provider, users) {
  const router = express.Router();
  let probe = null; // { at, weather, database } so UI polling does not hammer the upstream API

  async function probes() {
    if (!probe || Date.now() - probe.at > PROBE_TTL_MS) {
      const [weather, database] = await Promise.all([provider.ping(), users.ping()]);
      probe = { at: Date.now(), weather, database };
    }
    return probe;
  }

  // Liveness: is the process up? No dependencies, always cheap.
  router.get('/live', (_req, res) => res.json({ status: 'ok' }));

  // Readiness: can we serve data and sign people in?
  //   ok       everything works
  //   degraded something is down but the app still works (saved weather snapshot, or signed-in sessions without the database)
  //   down     cannot serve data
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
