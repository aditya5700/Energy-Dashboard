const express = require('express');
const { HttpError } = require('../lib/errors');
const { requireRole } = require('../middleware/auth');
const service = require('../services/energyService');
const { evaluateSites } = require('../services/alertService');

/** High-consumption alerts. app.js mounts this behind requireAuth. Everything is scoped to the caller's tenant. */
module.exports = function alertsRouter(provider, stores, logger) {
  const router = express.Router();
  const { sites, alertEvents } = stores;

  /** GET /api/alerts?siteId=1&threshold=25&period=month&month=YYYY-MM: days above the threshold (on-screen, calculated now). */
  router.get('/', async (req, res) => {
    if (!req.query.siteId) throw new HttpError(400, 'siteId is required');
    const site = await sites.findForTenant(req.user.tid, req.query.siteId);
    if (!site) throw new HttpError(404, 'Site not found');
    res.json(await service.getAlerts(provider, site, req.query));
  });

  /** GET /api/alerts/events: the stored alerts (newest first) and how many this user has not seen yet. Feeds the bell. */
  router.get('/events', async (req, res) => {
    const [events, unreadCount] = await Promise.all([
      alertEvents.listForTenant(req.user.tid, 50),
      alertEvents.countUnread(req.user.tid, req.user.uid),
    ]);
    res.json({ unreadCount, events });
  });

  /** POST /api/alerts/events/seen: the user opened the panel, so everything so far counts as read for them. */
  router.post('/events/seen', async (req, res) => {
    await alertEvents.markSeen(req.user.uid);
    res.status(204).end();
  });

  /** POST /api/alerts/run (admin): run the alert check now for this tenant's sites, the same code the worker runs on a timer. */
  router.post('/run', requireRole('admin'), async (req, res) => {
    const tenantSites = await sites.listByTenant(req.user.tid);
    res.json(await evaluateSites({ provider, stores, logger, sites: tenantSites }));
  });

  return router;
};
