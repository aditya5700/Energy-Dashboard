const express = require('express');
const { HttpError } = require('../lib/errors');
const { requireRole } = require('../middleware/auth');
const service = require('../services/energyService');

/** Site data. app.js mounts this behind requireAuth. Every lookup is scoped to the caller's tenant. */
module.exports = function sitesRouter(provider, sites) {
  const router = express.Router();

  /** GET /api/sites: the caller's tenant's sites, for the site dropdown. */
  router.get('/', async (req, res) => res.json((await sites.listByTenant(req.user.tid)).map(service.publicSite)));

  /** GET /api/sites/:siteId/energy?period=week|month|year&month=YYYY-MM&year=YYYY: series plus summary. */
  router.get('/:siteId/energy', async (req, res) => {
    const site = await sites.findForTenant(req.user.tid, req.params.siteId);
    if (!site) throw new HttpError(404, 'Site not found');
    res.json(await service.getEnergy(provider, site, req.query));
  });

  /**
   * PATCH /api/sites/:siteId (admin): change the site's alert threshold, { alertThresholdKwh }.
   * Only the threshold is editable here; the body is never allowed to change the site's tenant or anything else.
   */
  router.patch('/:siteId', requireRole('admin'), async (req, res) => {
    const value = Number(req.body?.alertThresholdKwh);
    if (!Number.isFinite(value) || value <= 0 || value > 100000) {
      throw new HttpError(400, 'alertThresholdKwh must be a positive number of kWh per day');
    }
    const site = await sites.updateThreshold(req.user.tid, req.params.siteId, value);
    if (!site) throw new HttpError(404, 'Site not found');
    res.json(service.publicSite(site));
  });

  return router;
};
