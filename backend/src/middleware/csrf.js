const { HttpError } = require('../lib/errors');

const HEADER_VALUE = 'energy-dashboard';

/**
 * Defence in depth for the two cookie-based endpoints (refresh, logout): the request must carry a custom header.
 * A browser will not add a custom header to a cross-site request without a CORS preflight, and this API
 * only allows its own origins, so a malicious page cannot forge it. SameSite=Strict on the cookie is the first layer.
 */
function requireCsrfHeader(req, _res, next) {
  if (req.get('x-requested-with') !== HEADER_VALUE) throw new HttpError(403, 'Missing or invalid request header');
  next();
}

module.exports = { requireCsrfHeader, CSRF_HEADER_VALUE: HEADER_VALUE };
