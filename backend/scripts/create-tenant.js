// Operator command: create a new customer tenant with its first admin. There is deliberately no public API for this.
// Run: npm run tenant:create -- <slug> "<Display name>" <admin-username> <admin-password>
const { createLogger } = require('../src/logger');
const { createPool } = require('../src/db/pool');
const { migrate } = require('../src/db/migrate');
const { createStores } = require('../src/services/stores');
const { createUser } = require('../src/services/userService');

/** Validates the arguments, creates the tenant, then its first admin through the same validation the API uses. */
(async () => {
  const [slug, name, username, password] = process.argv.slice(2);
  if (!slug || !name || !username || !password) {
    console.error('Usage: npm run tenant:create -- <slug> "<Display name>" <admin-username> <admin-password>');
    process.exit(2);
  }
  const pool = createPool(createLogger({ level: 'silent' }));
  await migrate(pool);
  const stores = createStores(pool);
  const tenant = await stores.tenants.create({ slug, name });
  await createUser(stores.users, tenant.id, { username, password, role: 'admin' });
  console.log(`created tenant "${tenant.slug}" (id ${tenant.id}) with admin "${username}"`);
  await pool.end();
})().catch((err) => {
  console.error(err.message || err.code);
  process.exit(1);
});
