const express = require('express');
const { HttpError } = require('../lib/errors');
const service = require('../services/energyService');

module.exports = function alertsRouter(provider) {
  const router = express.Router();

  // ?siteId=site-1  &threshold=25  &period=month  &month=YYYY-MM
  router.get('/', async (req, res) => {
    if (!req.query.siteId) throw new HttpError(400, 'siteId is required');
    res.json(await service.getAlerts(provider, req.query.siteId, req.query));
  });

  return router;
};
