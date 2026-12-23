const express = require('express');
const { createUser } = require('../services/userService');

module.exports = function usersRouter(users) {
  const router = express.Router();

  router.get('/', async (_req, res) => res.json(await users.list()));

  router.post('/', async (req, res) => {
    res.status(201).json(await createUser(users, req.body));
  });

  return router;
};
