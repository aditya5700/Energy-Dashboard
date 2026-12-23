const { HttpError } = require('../lib/errors');

const DB_UNAVAILABLE_CODES = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', '57P01', '57P03', '08000', '08001', '08006']);

const isDatabaseDown = (err) =>
  DB_UNAVAILABLE_CODES.has(err.code) || /timeout exceeded when trying to connect|Connection terminated/i.test(err.message || '');

function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

// Express 5 forwards errors thrown or rejected inside async handlers here.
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
