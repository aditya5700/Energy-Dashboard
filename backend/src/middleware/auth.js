const jwt = require('jsonwebtoken');
const config = require('../config');
const { HttpError } = require('../lib/errors');

function requireAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Sign in required');
  try {
    req.user = jwt.verify(token, config.jwtSecret);
    next();
  } catch {
    throw new HttpError(401, 'Session expired or invalid, please sign in again');
  }
}

/** Use after requireAuth. */
const requireRole = (role) => (req, _res, next) => {
  if (req.user?.role !== role) throw new HttpError(403, 'You do not have permission to do that');
  next();
};

module.exports = { requireAuth, requireRole };
