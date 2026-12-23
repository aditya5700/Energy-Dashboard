const express = require('express');
const { createUser } = require('../services/userService');

/** User management. app.js mounts this behind requireAuth and requireRole('admin'). */
module.exports = function usersRouter(users) {
  const router = express.Router();

  /** GET /api/users: everyone who can sign in (no password hashes). */
  router.get('/', async (_req, res) => res.json(await users.list()));

  /** POST /api/users: create a user from { username, password, role }. Returns 201 and the new user. */
  router.post('/', async (req, res) => {
    res.status(201).json(await createUser(users, req.body));
  });

  return router;
};
