const config = require('./src/config');
const { createApp } = require('./src/app');
const { createPool, waitForDatabase } = require('./src/db/pool');
const { createUserStore } = require('./src/services/userStore');
const { hashPassword } = require('./src/services/passwords');

/**
 * Starts the API: connect to PostgreSQL and create the tables, create the first admin if there are
 * no users yet, then start listening. If the database cannot be reached it exits with a clear message.
 */
async function main() {
  if (config.jwtSecret === 'dev-only-secret-change-me') {
    console.warn('Using the default JWT secret. Set JWT_SECRET for anything beyond a local demo.');
  }

  const pool = createPool();
  await waitForDatabase(pool);
  const users = createUserStore(pool);

  // First run: create the admin so there is someone who can sign in and add everyone else.
  if ((await users.count()) === 0) {
    await users.create({ username: config.admin.username, passwordHash: await hashPassword(config.admin.password), role: 'admin' });
    console.log(`Created first admin "${config.admin.username}"`);
  }

  createApp({ users }).listen(config.port, () => {
    console.log(`Energy API v${config.version} listening on http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
