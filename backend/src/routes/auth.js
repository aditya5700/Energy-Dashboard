const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../lib/errors');
const { hashPassword, verifyPassword } = require('../services/passwords');

// Verified against when the username does not exist, so a missing user costs the same time as a
// wrong password (otherwise response time would reveal which usernames exist).
const dummyHash = hashPassword('not-a-real-password');

/** POST /api/auth/login. `users` is the user store (PostgreSQL in production, in memory in tests). */
module.exports = function authRouter(users) {
  const router = express.Router();

  /**
   * Checks the username and password and returns a signed JWT that carries the role.
   * A wrong username and a wrong password return the same 401 message.
   */
  router.post('/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      throw new HttpError(400, 'username and password are required');
    }
    const user = await users.findByUsername(username);
    const valid = await verifyPassword(password, user ? user.passwordHash : await dummyHash);
    if (!user || !valid) throw new HttpError(401, 'Invalid username or password');

    const token = jwt.sign({ sub: user.username, role: user.role }, config.jwtSecret, { expiresIn: config.tokenTtl });
    res.json({ token, user: { username: user.username, role: user.role }, expiresIn: config.tokenTtl });
  });

  return router;
};
