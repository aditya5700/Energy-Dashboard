const { HttpError } = require('../lib/errors');
const { hashPassword } = require('./passwords');

const USERNAME = /^[a-z0-9._-]{3,32}$/;
const ROLES = ['admin', 'viewer'];

/**
 * Validates the input, hashes the password, then stores the user. Returns the user without the hash.
 * Usernames are case-insensitive (stored lowercase). Throws 400 for bad input, 409 if the name is taken.
 * The database repeats the username and role rules as CHECK constraints, as a second line of defence.
 */
async function createUser(store, input) {
  const { username, password, role } = input || {};
  if (typeof username !== 'string' || !USERNAME.test(username.toLowerCase())) {
    throw new HttpError(400, 'username must be 3-32 characters: letters, numbers, dot, dash or underscore');
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new HttpError(400, 'password must be 8 to 128 characters');
  }
  if (!ROLES.includes(role)) throw new HttpError(400, 'role must be admin or viewer');
  return store.create({ username, passwordHash: await hashPassword(password), role });
}

module.exports = { createUser };
