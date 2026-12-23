const { HttpError } = require('../lib/errors');
const { errorFields } = require('../logger');

// Error codes that mean "the database cannot be reached" (network errors and PostgreSQL connection/shutdown classes).
const DB_UNAVAILABLE_CODES = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', '57P01', '57P03', '08000', '08001', '08006']);

/** True if the error looks like a database outage rather than a bug. */
const isDatabaseDown = (err) =>
  DB_UNAVAILABLE_CODES.has(err.code) || /timeout exceeded when trying to connect|Connection terminated/i.test(err.message || '');

/** Runs when no route matched: turns the request into a 404 for the error handler. */
function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

/**
 * Builds the single place errors become responses (Express 5 forwards errors thrown inside async handlers here).
 *  - database outage -> 503 with a friendly message
 *  - HttpError       -> its own status and message
 *  - anything else   -> 500 "Internal server error" (details are logged with the request id, never sent to the client)
 */
function createErrorHandler(logger) {
  // eslint-disable-next-line no-unused-vars
  return function errorHandler(err, req, res, _next) {
    if (isDatabaseDown(err)) {
      logger.error('database unavailable', { id: req.id, ...errorFields(err) });
      return res.status(503).json({ error: 'The database is unavailable right now. Please try again shortly.' });
    }
    const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
    const expected = err instanceof HttpError || status < 500;
    if (!expected) logger.error('unhandled error', { id: req.id, ...errorFields(err) });
    res.status(status).json({ error: expected ? err.message : 'Internal server error' });
  };
}

module.exports = { notFound, createErrorHandler };
