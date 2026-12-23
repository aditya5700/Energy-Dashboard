const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../lib/errors');
const { hashPassword, verifyPassword } = require('./passwords');

// Verified against when the username does not exist, so a missing user costs the same time as a
// wrong password (otherwise response time would reveal which usernames exist).
const dummyHash = hashPassword('not-a-real-password');

/** SHA-256 of a token. Refresh tokens are 256 random bits, so a fast hash is enough; the database never holds the token itself. */
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/** The user fields the browser may see. */
const publicUser = (user) => ({
  username: user.username,
  role: user.role,
  tenant: { id: user.tenantId, name: user.tenantName },
});

/**
 * Login, refresh and logout.
 *  - Access token (JWT, 15 min): proves who you are on each API call. Carries user, tenant and role.
 *  - Refresh token (random, 7 days, httpOnly cookie): can only be exchanged for a new pair at /auth/refresh.
 *    It is single-use. Each exchange issues a new one in the same "family". If an old one shows up again
 *    (someone copied it), the whole family is revoked and everyone on it has to sign in again.
 * `now` is injectable so tests can move the clock.
 */
function createSessionService({ stores, logger, now = () => new Date() }) {
  /** Signs an access token and creates the next refresh token in a family. */
  async function issue(user, familyId) {
    const accessToken = jwt.sign(
      { sub: user.username, uid: user.id, tid: user.tenantId, role: user.role },
      config.jwtSecret,
      { algorithm: 'HS256', expiresIn: config.accessTokenTtlSeconds },
    );
    const refreshToken = crypto.randomBytes(32).toString('base64url');
    await stores.refreshTokens.create({
      userId: user.id,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(now().getTime() + config.refreshTtlMs),
    });
    return { accessToken, refreshToken, expiresIn: config.accessTokenTtlSeconds, user: publicUser(user) };
  }

  /**
   * Checks the username and password and starts a new session (a new token family).
   * A wrong username and a wrong password return the same 401 message.
   */
  async function login(username, password) {
    if (typeof username !== 'string' || typeof password !== 'string') {
      throw new HttpError(400, 'username and password are required');
    }
    const user = await stores.users.findByUsername(username);
    const valid = await verifyPassword(password, user ? user.passwordHash : await dummyHash);
    if (!user || !valid) throw new HttpError(401, 'Invalid username or password');
    return issue(user, crypto.randomUUID());
  }

  /**
   * Exchanges a refresh token for a new access token and a new refresh token (rotation).
   * Rejects unknown, expired, revoked and already-used tokens with the same 401.
   * Reusing a token after the grace period is treated as theft and revokes the whole family.
   */
  async function refresh(rawToken) {
    const expired = new HttpError(401, 'Session expired, please sign in again');
    if (!rawToken) throw expired;

    const token = await stores.refreshTokens.findByHash(sha256(rawToken));
    if (!token || token.revokedAt || token.expiresAt <= now()) throw expired;

    if (token.usedAt) {
      const sinceUse = now().getTime() - token.usedAt.getTime();
      if (sinceUse > config.refreshReuseGraceMs) {
        await stores.refreshTokens.revokeFamily(token.familyId);
        logger.warn('refresh token reuse detected, session family revoked', { userId: token.userId, familyId: token.familyId });
      }
      throw expired;
    }

    if (!(await stores.refreshTokens.markUsed(token.id))) throw expired; // lost a race with another request
    const user = await stores.users.findById(token.userId);
    if (!user) throw expired;
    return issue(user, token.familyId);
  }

  /** Revokes the whole token family for this refresh token, ending the session on every tab. Unknown tokens are ignored. */
  async function logout(rawToken) {
    if (!rawToken) return;
    const token = await stores.refreshTokens.findByHash(sha256(rawToken));
    if (token) await stores.refreshTokens.revokeFamily(token.familyId);
  }

  return { login, refresh, logout };
}

module.exports = { createSessionService };
