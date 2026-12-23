const { HttpError } = require('../lib/errors');

function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

// Express 5 forwards errors thrown or rejected inside async handlers here.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500 && !(err instanceof HttpError)) console.error(err);
  res.status(status).json({
    error: status >= 500 && !(err instanceof HttpError) ? 'Internal server error' : err.message,
  });
}

module.exports = { notFound, errorHandler };
