const { HttpError } = require('../lib/errors');

const UNIQUE_VIOLATION = '23505'; // PostgreSQL error code for a duplicate unique value
const toId = (value) => Number(value); // BIGINT columns come back from the driver as strings

/**
 * All database access lives here. Every query is parameterised ($1, $2...), so user input is never
 * concatenated into SQL. Anything that belongs to a tenant takes the tenant id as an argument and
 * puts it in the WHERE clause, so a query cannot return another tenant's rows by accident.
 */
function createStores(pool) {
  const q = (sql, params) => pool.query(sql, params);

  // ---- tenants
  const toTenant = (r) => ({ id: toId(r.id), slug: r.slug, name: r.name });
  const tenants = {
    /** Finds a tenant by its short name (for example "demo"), or null. */
    async findBySlug(slug) {
      const { rows } = await q('SELECT id, slug, name FROM tenants WHERE slug = $1', [slug]);
      return rows[0] ? toTenant(rows[0]) : null;
    },
    /** Creates a tenant. A duplicate slug becomes a friendly 409. */
    async create({ slug, name }) {
      try {
        const { rows } = await q('INSERT INTO tenants (slug, name) VALUES ($1, $2) RETURNING id, slug, name', [slug, name]);
        return toTenant(rows[0]);
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw new HttpError(409, `Tenant "${slug}" already exists`);
        throw err;
      }
    },
  };

  // ---- users
  const USER_COLUMNS = 'u.id, u.tenant_id, t.name AS tenant_name, u.username, u.role, u.created_at';
  const toUser = (r) => ({
    id: toId(r.id),
    tenantId: toId(r.tenant_id),
    tenantName: r.tenant_name,
    username: r.username,
    role: r.role,
    createdAt: r.created_at,
  });
  const users = {
    /** One user including the password hash (needed to log in), or null. Usernames are unique across all tenants. */
    async findByUsername(username) {
      const { rows } = await q(
        `SELECT ${USER_COLUMNS}, u.password_hash FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.username = $1`,
        [username.toLowerCase()],
      );
      return rows[0] ? { ...toUser(rows[0]), passwordHash: rows[0].password_hash } : null;
    },
    /** One user by id (used when a refresh token is exchanged), or null. */
    async findById(id) {
      const { rows } = await q(`SELECT ${USER_COLUMNS} FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.id = $1`, [id]);
      return rows[0] ? toUser(rows[0]) : null;
    },
    /** Everyone in one tenant, oldest first, without hashes. */
    async listByTenant(tenantId) {
      const { rows } = await q(
        `SELECT ${USER_COLUMNS} FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.tenant_id = $1 ORDER BY u.created_at, u.id`,
        [tenantId],
      );
      return rows.map(toUser);
    },
    /** Total users across all tenants. Used on startup to decide whether to create the first admin. */
    async count() {
      const { rows } = await q('SELECT count(*)::int AS n FROM users');
      return rows[0].n;
    },
    /** Inserts a user into a tenant. A duplicate username becomes a friendly 409. Returns the user without the hash. */
    async create({ tenantId, username, passwordHash, role }) {
      try {
        const { rows } = await q(
          'INSERT INTO users (tenant_id, username, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
          [tenantId, username.toLowerCase(), passwordHash, role],
        );
        return users.findById(rows[0].id);
      } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw new HttpError(409, `Username "${username}" is already taken`);
        throw err;
      }
    },
  };

  // ---- sites
  const SITE_COLUMNS =
    'id, tenant_id, name, city, latitude, longitude, kwp, base_load_kwh, cooling_kwh_per_deg_c, alert_threshold_kwh';
  const toSite = (r) => ({
    id: toId(r.id),
    tenantId: toId(r.tenant_id),
    name: r.name,
    city: r.city,
    latitude: r.latitude,
    longitude: r.longitude,
    kwp: r.kwp,
    baseLoadKwh: r.base_load_kwh,
    coolingKwhPerDegC: r.cooling_kwh_per_deg_c,
    alertThresholdKwh: r.alert_threshold_kwh,
  });
  const sites = {
    /** A tenant's sites, in creation order. */
    async listByTenant(tenantId) {
      const { rows } = await q(`SELECT ${SITE_COLUMNS} FROM sites WHERE tenant_id = $1 ORDER BY id`, [tenantId]);
      return rows.map(toSite);
    },
    /**
     * One site, only if it belongs to this tenant. Another tenant's site returns null, the same as a site
     * that does not exist, so the API answers 404 and never confirms that the id exists elsewhere.
     * A non-numeric id is rejected here, because PostgreSQL would raise an error for it.
     */
    async findForTenant(tenantId, id) {
      if (!/^\d{1,15}$/.test(String(id))) return null;
      const { rows } = await q(`SELECT ${SITE_COLUMNS} FROM sites WHERE tenant_id = $1 AND id = $2`, [tenantId, id]);
      return rows[0] ? toSite(rows[0]) : null;
    },
    /** Every site of every tenant. Only for the background worker, which runs outside any one user's request. */
    async listAll() {
      const { rows } = await q(`SELECT ${SITE_COLUMNS} FROM sites ORDER BY id`);
      return rows.map(toSite);
    },
    /** Changes a site's alert threshold, only if the site belongs to this tenant. Returns the site, or null. */
    async updateThreshold(tenantId, id, thresholdKwh) {
      if (!/^\d{1,15}$/.test(String(id))) return null;
      const { rows } = await q(
        `UPDATE sites SET alert_threshold_kwh = $3 WHERE tenant_id = $1 AND id = $2 RETURNING ${SITE_COLUMNS}`,
        [tenantId, id, thresholdKwh],
      );
      return rows[0] ? toSite(rows[0]) : null;
    },
    /** How many sites a tenant has. */
    async countForTenant(tenantId) {
      const { rows } = await q('SELECT count(*)::int AS n FROM sites WHERE tenant_id = $1', [tenantId]);
      return rows[0].n;
    },
    /** Adds a site to a tenant. */
    async create(tenantId, s) {
      const { rows } = await q(
        `INSERT INTO sites (tenant_id, name, city, latitude, longitude, kwp, base_load_kwh, cooling_kwh_per_deg_c, alert_threshold_kwh)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${SITE_COLUMNS}`,
        [tenantId, s.name, s.city, s.latitude, s.longitude, s.kwp, s.baseLoadKwh, s.coolingKwhPerDegC, s.alertThresholdKwh],
      );
      return toSite(rows[0]);
    },
  };

  // ---- refresh tokens
  const toToken = (r) => ({
    id: toId(r.id),
    userId: toId(r.user_id),
    familyId: r.family_id,
    expiresAt: r.expires_at,
    usedAt: r.used_at,
    revokedAt: r.revoked_at,
  });
  const refreshTokens = {
    /** Stores a new refresh token (as a hash). */
    async create({ userId, familyId, tokenHash, expiresAt }) {
      await q('INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)', [
        userId, familyId, tokenHash, expiresAt,
      ]);
    },
    /** Looks a token up by its hash, or null. */
    async findByHash(tokenHash) {
      const { rows } = await q(
        'SELECT id, user_id, family_id, expires_at, used_at, revoked_at FROM refresh_tokens WHERE token_hash = $1',
        [tokenHash],
      );
      return rows[0] ? toToken(rows[0]) : null;
    },
    /**
     * Marks a token as used. Returns false if it was already used or revoked, which happens when two requests
     * race with the same token. The single UPDATE makes this atomic: only one caller can win.
     */
    async markUsed(id) {
      const { rowCount } = await q('UPDATE refresh_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL AND revoked_at IS NULL', [id]);
      return rowCount === 1;
    },
    /** Revokes every token descended from one login. Used on logout and when token reuse is detected. */
    async revokeFamily(familyId) {
      await q('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [familyId]);
    },
    /** Deletes tokens that expired more than a day ago, to keep the table small. Returns how many. */
    async purgeExpired() {
      const { rowCount } = await q("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '1 day'");
      return rowCount;
    },
  };

  // ---- alert events
  const toEvent = (r) => ({
    id: toId(r.id),
    siteId: toId(r.site_id),
    siteName: r.site_name,
    date: r.event_date,
    consumptionKwh: r.consumption_kwh,
    thresholdKwh: r.threshold_kwh,
    excessKwh: r.excess_kwh,
    severity: r.severity,
    createdAt: r.created_at,
  });
  const alertEvents = {
    /**
     * Records one alert, or refreshes it if that site and day already has one (same day, new numbers after a
     * threshold change). Returns true if a NEW row was created. `xmax = 0` is how PostgreSQL tells an insert from an update here.
     */
    async upsert(tenantId, siteId, e) {
      const { rows } = await q(
        `INSERT INTO alert_events (tenant_id, site_id, event_date, consumption_kwh, threshold_kwh, excess_kwh, severity)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (site_id, event_date) DO UPDATE
           SET consumption_kwh = EXCLUDED.consumption_kwh, threshold_kwh = EXCLUDED.threshold_kwh,
               excess_kwh = EXCLUDED.excess_kwh, severity = EXCLUDED.severity
         RETURNING (xmax = 0) AS inserted`,
        [tenantId, siteId, e.date, e.consumptionKwh, e.thresholdKwh, e.excessKwh, e.severity],
      );
      return rows[0].inserted;
    },
    /** A tenant's newest alerts (by day), each with its site name. */
    async listForTenant(tenantId, limit) {
      const { rows } = await q(
        `SELECT a.id, a.site_id, s.name AS site_name, to_char(a.event_date, 'YYYY-MM-DD') AS event_date,
                a.consumption_kwh, a.threshold_kwh, a.excess_kwh, a.severity, a.created_at
         FROM alert_events a JOIN sites s ON s.id = a.site_id
         WHERE a.tenant_id = $1 ORDER BY a.event_date DESC, a.id DESC LIMIT $2`,
        [tenantId, limit],
      );
      return rows.map(toEvent);
    },
    /** How many of the tenant's alerts the user has not seen yet (created after they last opened the panel). */
    async countUnread(tenantId, userId) {
      const { rows } = await q(
        `SELECT count(*)::int AS n FROM alert_events a, users u
         WHERE a.tenant_id = $1 AND u.id = $2 AND u.tenant_id = $1 AND (u.alerts_seen_at IS NULL OR a.created_at > u.alerts_seen_at)`,
        [tenantId, userId],
      );
      return rows[0].n;
    },
    /** Marks everything as seen for this user, as of now. */
    async markSeen(userId) {
      await q('UPDATE users SET alerts_seen_at = now() WHERE id = $1', [userId]);
    },
  };

  // ---- locks
  const locks = {
    /**
     * Runs `fn` only if no other process holds this advisory lock. Returns { ran: false } when another worker is
     * already running, so two copies of the worker never evaluate at the same time. The lock belongs to one
     * database connection, so it is taken and released on the same dedicated client, and it is freed automatically
     * if the process dies.
     */
    async runExclusive(key, fn) {
      const client = await pool.connect();
      try {
        const { rows } = await client.query('SELECT pg_try_advisory_lock($1) AS got', [key]);
        if (!rows[0].got) return { ran: false };
        try {
          return { ran: true, value: await fn() };
        } finally {
          await client.query('SELECT pg_advisory_unlock($1)', [key]);
        }
      } finally {
        client.release();
      }
    },
  };

  /** Runs SELECT 1 to see whether the database answers. Used by the health check; never throws. */
  async function ping() {
    const started = Date.now();
    try {
      await q('SELECT 1');
      return { ok: true, latencyMs: Date.now() - started };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - started, error: err.message };
    }
  }

  return { tenants, users, sites, refreshTokens, alertEvents, locks, ping };
}

module.exports = { createStores };
