const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../lib/errors');
const { requireAuth } = require('../middleware/auth');

// Compare via hashes so the check takes the same time whatever the input.
const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, 'username and password are required');
  }
  // Evaluate both so a wrong username and a wrong password are indistinguishable.
  const userOk = same(username, config.admin.username);
  const passOk = same(password, config.admin.password);
  if (!(userOk && passOk)) throw new HttpError(401, 'Invalid username or password');

  const token = jwt.sign({ sub: username, role: 'admin' }, config.jwtSecret, { expiresIn: config.tokenTtl });
  res.json({ token, user: { username, role: 'admin' }, expiresIn: config.tokenTtl });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ username: req.user.sub, role: req.user.role });
});

module.exports = router;
