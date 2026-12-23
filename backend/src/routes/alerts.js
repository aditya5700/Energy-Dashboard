const express = require('express');
const { HttpError } = require('../lib/errors');
const service = require('../services/energyService');

/** High-consumption alerts. app.js mounts this behind requireAuth. Scoped to the caller's tenant. */
module.exports = function alertsRouter(provider, sites) {
  const router = express.Router();

  /** GET /api/alerts?siteId=1&threshold=25&period=month&month=YYYY-MM: days above the threshold. */
  router.get('/', async (req, res) => {
    if (!req.query.siteId) throw new HttpError(400, 'siteId is required');
    const site = await sites.findForTenant(req.user.tid, req.query.siteId);
    if (!site) throw new HttpError(404, 'Site not found');
    res.json(await service.getAlerts(provider, site, req.query));
  });

  return router;
};
