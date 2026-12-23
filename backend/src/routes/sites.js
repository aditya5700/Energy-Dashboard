const express = require('express');
const service = require('../services/energyService');

/** Site data. app.js mounts this behind requireAuth. */
module.exports = function sitesRouter(provider) {
  const router = express.Router();

  /** GET /api/sites: the list for the site dropdown. */
  router.get('/', (_req, res) => res.json(service.sites()));

  /** GET /api/sites/:siteId/energy?period=week|month|year&month=YYYY-MM&year=YYYY: series plus summary. */
  router.get('/:siteId/energy', async (req, res) => {
    res.json(await service.getEnergy(provider, req.params.siteId, req.query));
  });

  return router;
};
