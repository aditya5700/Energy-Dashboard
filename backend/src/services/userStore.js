const { HttpError } = require('../lib/errors');

const COLUMNS = 'id, username, role, created_at';
const UNIQUE_VIOLATION = '23505';

const toUser = (row) => ({ id: Number(row.id), username: row.username, role: row.role, createdAt: row.created_at });

/** Users in PostgreSQL. Every query is parameterised. */
function createUserStore(pool) {
  return {
    async findByUsername(username) {
      const { rows } = await pool.query(`SELECT ${COLUMNS}, password_hash FROM users WHERE username = $1`, [username.toLowerCase()]);
      return rows[0] ? { ...toUser(rows[0]), passwordHash: rows[0].password_hash } : null;
    },

    async list() {
      const { rows } = await pool.query(`SELECT ${COLUMNS} FROM users ORDER BY created_at, id`);
      return rows.map(toUser);
    },

    async count() {
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
      return rows[0].n;
    },

    async create({ username, passwordHash, role }) {
      try {
        const { rows } = await pool.query(
          `INSERT INTO users (username, password_hash, role) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
          [username.toLowerCase(), passwordHash, role],
        );
        return toUser(rows[0]);
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw new HttpError(409, `Username "${username}" is already taken`);
        throw err;
      }
    },

    /** Used by the health check. Never throws. */
    async ping() {
      const started = Date.now();
      try {
        await pool.query('SELECT 1');
        return { ok: true, latencyMs: Date.now() - started };
      } catch (err) {
        return { ok: false, latencyMs: Date.now() - started, error: err.message };
      }
    },
  };
}

module.exports = { createUserStore };
