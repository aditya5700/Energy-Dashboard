const express = require('express');
const cors = require('cors');
const config = require('./config');
const { createWeatherProvider } = require('./services/weatherProvider');
const { requireAuth, requireRole } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errors');

/**
 * Builds the Express app (does not start listening). The weather provider and user store are
 * injectable so tests can run without the network or a database.
 * Order matters: middleware first, then routes, then the 404 and error handlers last.
 */
function createApp({ provider = createWeatherProvider(), users } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', require('./routes/health')(provider, users)); // public
  app.use('/api/auth', require('./routes/auth')(users)); // public: it is how you get a token
  app.use('/api/users', requireAuth, requireRole('admin'), require('./routes/users')(users)); // admin only
  app.use('/api/sites', requireAuth, require('./routes/sites')(provider)); // any signed-in user
  app.use('/api/alerts', requireAuth, require('./routes/alerts')(provider)); // any signed-in user

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
