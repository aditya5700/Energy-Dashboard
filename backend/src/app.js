const express = require('express');
const cors = require('cors');
const config = require('./config');
const { logger: defaultLogger } = require('./logger');
const { createWeatherProvider } = require('./services/weatherProvider');
const { createSessionService } = require('./services/sessionService');
const { requireAuth, requireRole } = require('./middleware/auth');
const { requestLogger } = require('./middleware/requestLogger');
const { notFound, createErrorHandler } = require('./middleware/errors');

/**
 * Builds the Express app (does not start listening). The stores (database access), the weather provider
 * and the logger are injectable, so tests can swap in fakes or a throwaway database.
 * Order matters: logging and parsing first, then routes, then the 404 and error handlers last.
 */
function createApp({ stores, provider = createWeatherProvider(), logger = defaultLogger }) {
  const app = express();
  const session = createSessionService({ stores, logger });

  app.disable('x-powered-by');
  app.use(requestLogger(logger));
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', require('./routes/health')(provider, stores.ping)); // public
  app.use('/api/auth', require('./routes/auth')(session)); // public: it is how you get tokens
  app.use('/api/users', requireAuth, requireRole('admin'), require('./routes/users')(stores.users)); // tenant admins only
  app.use('/api/sites', requireAuth, require('./routes/sites')(provider, stores.sites)); // any signed-in user, own tenant
  app.use('/api/alerts', requireAuth, require('./routes/alerts')(provider, stores, logger)); // any signed-in user, own tenant

  app.use(notFound);
  app.use(createErrorHandler(logger));
  return app;
}

module.exports = { createApp };
