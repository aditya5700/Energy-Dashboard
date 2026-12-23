const { HttpError } = require('../lib/errors');
const { hashPassword } = require('./passwords');

const USERNAME = /^[a-z0-9._-]{3,32}$/;
const ROLES = ['admin', 'viewer'];

/**
 * Validates the input, hashes the password, then stores the user in the given tenant. Returns the user without the hash.
 * The tenant is passed in by the caller (from the verified token), never read from the request body.
 * Usernames are case-insensitive (stored lowercase) and unique across all tenants.
 * Throws 400 for bad input, 409 if the name is taken. The database repeats the rules as CHECK constraints.
 */
async function createUser(users, tenantId, input) {
  const { username, password, role } = input || {};
  if (typeof username !== 'string' || !USERNAME.test(username.toLowerCase())) {
    throw new HttpError(400, 'username must be 3-32 characters: letters, numbers, dot, dash or underscore');
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new HttpError(400, 'password must be 8 to 128 characters');
  }
  if (!ROLES.includes(role)) throw new HttpError(400, 'role must be admin or viewer');
  return users.create({ tenantId, username, passwordHash: await hashPassword(password), role });
}

module.exports = { createUser };
