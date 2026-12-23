const express = require('express');
const service = require('../services/energyService');

module.exports = function sitesRouter(provider) {
  const router = express.Router();

  router.get('/', (_req, res) => res.json(service.sites()));

  // ?period=week|month|year  &month=YYYY-MM  &year=YYYY
  router.get('/:siteId/energy', async (req, res) => {
    res.json(await service.getEnergy(provider, req.params.siteId, req.query));
  });

  return router;
};
