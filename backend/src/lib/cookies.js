const config = require('../config');

/** Reads one cookie from the request's Cookie header (no cookie-parser dependency needed for a single value). */
function readCookie(req, name) {
  const header = req.get('cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

// httpOnly: JavaScript cannot read it, so an XSS bug cannot steal it.
// sameSite strict: the browser never sends it on cross-site requests, which blocks CSRF.
// path: only sent to /api/auth, not to every API call.
const baseOptions = () => ({ httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, path: '/api/auth' });

/** Sets the refresh-token cookie. */
const setRefreshCookie = (res, token) =>
  res.cookie(config.refreshCookieName, token, { ...baseOptions(), maxAge: config.refreshTtlMs });

/** Removes the refresh-token cookie. */
const clearRefreshCookie = (res) => res.clearCookie(config.refreshCookieName, baseOptions());

module.exports = { readCookie, setRefreshCookie, clearRefreshCookie };
