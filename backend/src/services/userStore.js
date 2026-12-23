const { HttpError } = require('../lib/errors');

const COLUMNS = 'id, username, role, created_at';
const UNIQUE_VIOLATION = '23505'; // PostgreSQL error code for a duplicate unique value

/** Database row -> API shape. `id` is BIGINT, which the driver returns as a string. */
const toUser = (row) => ({ id: Number(row.id), username: row.username, role: row.role, createdAt: row.created_at });

/**
 * Users in PostgreSQL. Every query is parameterised ($1, $2...), so user input is never
 * concatenated into SQL. The same method names are implemented in memory by test/helpers.js.
 */
function createUserStore(pool) {
  return {
    /** One user including the password hash (needed to log in), or null. The only method that returns the hash. */
    async findByUsername(username) {
      const { rows } = await pool.query(`SELECT ${COLUMNS}, password_hash FROM users WHERE username = $1`, [username.toLowerCase()]);
      return rows[0] ? { ...toUser(rows[0]), passwordHash: rows[0].password_hash } : null;
    },

    /** All users, oldest first, without hashes. */
    async list() {
      const { rows } = await pool.query(`SELECT ${COLUMNS} FROM users ORDER BY created_at, id`);
      return rows.map(toUser);
    },

    /** Number of users. Used on startup to decide whether to create the first admin. */
    async count() {
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
      return rows[0].n;
    },

    /** Inserts a user. A duplicate username (unique constraint) becomes a friendly 409. */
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

    /** Runs SELECT 1 to see whether the database answers. Used by the health check; never throws. */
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
