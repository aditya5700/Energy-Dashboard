const express = require('express');
const config = require('../config');

const PROBE_TTL_MS = 30 * 1000;

module.exports = function healthRouter(provider) {
  const router = express.Router();
  let probe = null; // { at, result } so the UI polling does not hammer the upstream API

  async function upstream() {
    if (!probe || Date.now() - probe.at > PROBE_TTL_MS) {
      probe = { at: Date.now(), result: await provider.ping() };
    }
    return { ...probe.result, checkedAt: new Date(probe.at).toISOString() };
  }

  // Liveness: is the process up? No dependencies, always cheap.
  router.get('/live', (_req, res) => res.json({ status: 'ok' }));

  // Readiness: can we serve data? Reports upstream and fallback state.
  router.get('/', async (_req, res) => {
    const [up, snapshot] = await Promise.all([upstream(), provider.snapshotInfo()]);
    const canServe = up.ok || snapshot.available;
    const status = up.ok ? 'ok' : canServe ? 'degraded' : 'down';

    res.status(canServe ? 200 : 503).json({
      status,
      version: config.version,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: {
        weatherApi: { status: up.ok ? 'up' : 'down', latencyMs: up.latencyMs, checkedAt: up.checkedAt, error: up.error },
        snapshot,
        lastDataSource: provider.state.lastSource,
      },
    });
  });

  return router;
};
