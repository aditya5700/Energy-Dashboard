const express = require('express');
const { requireCsrfHeader } = require('../middleware/csrf');
const { readCookie, setRefreshCookie, clearRefreshCookie } = require('../lib/cookies');
const config = require('../config');

/**
 * Session endpoints. The access token is returned in the JSON body (the app keeps it in memory);
 * the refresh token travels only in an httpOnly cookie, so page scripts never see it.
 */
module.exports = function authRouter(session) {
  const router = express.Router();

  /** Sends the new access token and sets the rotated refresh cookie. */
  const respond = (res, result) => {
    setRefreshCookie(res, result.refreshToken);
    res.json({ accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user });
  };

  /** POST /api/auth/login: { username, password } -> access token, user and tenant, plus the refresh cookie. */
  router.post('/login', async (req, res) => {
    const { username, password } = req.body || {};
    respond(res, await session.login(username, password));
  });

  /** POST /api/auth/refresh: uses the refresh cookie. Also how the app restores a session after a page reload. */
  router.post('/refresh', requireCsrfHeader, async (req, res) => {
    try {
      respond(res, await session.refresh(readCookie(req, config.refreshCookieName)));
    } catch (err) {
      if (err.status === 401) clearRefreshCookie(res); // a dead cookie is useless, remove it
      throw err;
    }
  });

  /** POST /api/auth/logout: revokes the session on the server and clears the cookie. Always 204. */
  router.post('/logout', requireCsrfHeader, async (req, res) => {
    await session.logout(readCookie(req, config.refreshCookieName));
    clearRefreshCookie(res);
    res.status(204).end();
  });

  return router;
};
