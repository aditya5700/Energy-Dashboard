// Prints the PostgreSQL version, the tables, and the users (never the password hashes).
// Run: npm run db:check
const config = require('../src/config');
const { createPool } = require('../src/db/pool');

/** Connects with the same settings as the API and prints a short report. */
(async () => {
  const pool = createPool();
  const one = async (sql) => (await pool.query(sql)).rows;

  console.log('version:', (await one('SELECT version()'))[0].version.split(',')[0]);
  console.log('database:', config.databaseUrl.replace(/:[^:@/]*@/, ':***@'));
  console.log('tables:', (await one("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")).map((r) => r.table_name).join(', '));
  console.table(await one('SELECT id, username, role, created_at FROM users ORDER BY id'));
  await pool.end();
})().catch((err) => {
  console.error('Cannot reach the database:', err.message || err.code);
  process.exit(1);
});
