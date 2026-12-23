const crypto = require('node:crypto');

const SAFE_ID = /^[\w-]{8,64}$/;

/**
 * Gives every request an id (reusing a safe incoming X-Request-Id, so a trace can span services),
 * returns it in the X-Request-Id response header, and logs one line when the response finishes:
 * method, path (no query string), status, duration, and who (username and tenant) if signed in.
 * Health checks are skipped because the UI polls them every 30 seconds.
 */
function requestLogger(logger) {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    req.id = incoming && SAFE_ID.test(incoming) ? incoming : crypto.randomUUID();
    res.set('X-Request-Id', req.id);
    const started = process.hrtime.bigint();

    res.on('finish', () => {
      const path = req.originalUrl.split('?')[0];
      if (path.startsWith('/api/health')) return;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      logger[level]('request', {
        id: req.id,
        method: req.method,
        path,
        status: res.statusCode,
        ms: Math.round(Number(process.hrtime.bigint() - started) / 1e5) / 10,
        user: req.user?.sub,
        tenant: req.user?.tid,
      });
    });
    next();
  };
}

module.exports = { requestLogger };
