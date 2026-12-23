// Prints the PostgreSQL version, applied migrations, tenants and users (never the password hashes).
// Run: npm run db:check
const config = require('../src/config');
const { createLogger } = require('../src/logger');
const { createPool, maskUrl } = require('../src/db/pool');

/** Connects with the same settings as the API and prints a short report. */
(async () => {
  const pool = createPool(createLogger({ level: 'silent' }));
  const rows = async (sql) => (await pool.query(sql)).rows;

  console.log('version:', (await rows('SELECT version()'))[0].version.split(',')[0]);
  console.log('database:', maskUrl(config.databaseUrl));
  console.log('migrations:', (await rows('SELECT name FROM schema_migrations ORDER BY name')).map((r) => r.name).join(', '));
  console.table(await rows(`SELECT t.slug AS tenant, (SELECT count(*) FROM users u WHERE u.tenant_id = t.id)::int AS users,
                                   (SELECT count(*) FROM sites s WHERE s.tenant_id = t.id)::int AS sites FROM tenants t ORDER BY t.id`));
  console.table(await rows(`SELECT u.id, t.slug AS tenant, u.username, u.role FROM users u JOIN tenants t ON t.id = u.tenant_id ORDER BY u.id`));
  await pool.end();
})().catch((err) => {
  console.error('Cannot reach the database:', err.message || err.code);
  process.exit(1);
});
