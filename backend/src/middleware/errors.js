const { HttpError } = require('../lib/errors');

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
 * The single place errors become responses (Express 5 forwards errors thrown inside async handlers here).
 *  - database outage -> 503 with a friendly message
 *  - HttpError       -> its own status and message
 *  - anything else   -> 500 "Internal server error" (details are logged, never sent to the client)
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (isDatabaseDown(err)) {
    return res.status(503).json({ error: 'The database is unavailable right now. Please try again shortly.' });
  }
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500 && !(err instanceof HttpError)) console.error(err);
  res.status(status).json({
    error: status >= 500 && !(err instanceof HttpError) ? 'Internal server error' : err.message,
  });
}

module.exports = { notFound, errorHandler };
