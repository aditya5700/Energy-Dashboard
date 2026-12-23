const { HttpError } = require('../src/lib/errors');
const { hashPassword } = require('../src/services/passwords');


/** Same method names as the PostgreSQL user store (src/services/userStore.js), kept in memory. `up: false` makes ping() report a database outage. */
function createMemoryUsers({ up = true } = {}) {
  const rows = [];
  return {
    async findByUsername(username) {
      return rows.find((u) => u.username === username.toLowerCase()) || null;
    },
    async list() {
      return rows.map(({ passwordHash, ...user }) => user);
    },
    async count() {
      return rows.length;
    },
    async create({ username, passwordHash, role }) {
      if (rows.some((u) => u.username === username.toLowerCase())) throw new HttpError(409, `Username "${username}" is already taken`);
      const user = { id: rows.length + 1, username: username.toLowerCase(), passwordHash, role, createdAt: new Date().toISOString() };
      rows.push(user);
      const { passwordHash: _omit, ...publicUser } = user;
      return publicUser;
    },
    async ping() {
      return up ? { ok: true, latencyMs: 2 } : { ok: false, latencyMs: 2, error: 'connection refused' };
    },
  };
}

/** Users store with one admin (admin / admin-pass-1) and one viewer (viewer / viewer-pass-1). */
async function seededUsers(options) {
  const users = createMemoryUsers(options);
  await users.create({ username: 'admin', passwordHash: await hashPassword('admin-pass-1'), role: 'admin' });
  await users.create({ username: 'viewer', passwordHash: await hashPassword('viewer-pass-1'), role: 'viewer' });
  return users;
}

module.exports = { seededUsers };
