const express = require('express');
const cors = require('cors');
const config = require('./config');
const { createWeatherProvider } = require('./services/weatherProvider');
const { requireAuth, requireRole } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errors');

// The provider and user store are injectable so tests can run without the network or a database.
function createApp({ provider = createWeatherProvider(), users } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', require('./routes/health')(provider, users));
  app.use('/api/auth', require('./routes/auth')(users));
  app.use('/api/users', requireAuth, requireRole('admin'), require('./routes/users')(users));
  app.use('/api/sites', requireAuth, require('./routes/sites')(provider));
  app.use('/api/alerts', requireAuth, require('./routes/alerts')(provider));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
