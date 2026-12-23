const express = require('express');
const { createUser } = require('../services/userService');

/** User management for the signed-in admin's own tenant. app.js mounts this behind requireAuth and requireRole('admin'). */
module.exports = function usersRouter(users) {
  const router = express.Router();

  /** GET /api/users: people in the caller's tenant (no password hashes). */
  router.get('/', async (req, res) => res.json(await users.listByTenant(req.user.tid)));

  /** POST /api/users: create a user in the caller's tenant from { username, password, role }. Returns 201 and the new user. */
  router.post('/', async (req, res) => {
    res.status(201).json(await createUser(users, req.user.tid, req.body));
  });

  return router;
};
