const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../lib/errors');
const { requireAuth } = require('../middleware/auth');
const { hashPassword, verifyPassword } = require('../services/passwords');

// Verified against when the username does not exist, so a missing user costs the same time as a wrong password.
const dummyHash = hashPassword('not-a-real-password');

module.exports = function authRouter(users) {
  const router = express.Router();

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

  router.get('/me', requireAuth, (req, res) => res.json({ username: req.user.sub, role: req.user.role }));

  return router;
};
