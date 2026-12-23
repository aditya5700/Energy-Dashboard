// Adds a second tenant ("Sunrise Facilities") with its own admin and sites, so you can show that tenants
// cannot see each other's data. Safe to run more than once. Run: npm run seed:demo
const { createLogger } = require('../src/logger');
const { createPool } = require('../src/db/pool');
const { migrate } = require('../src/db/migrate');
const { createStores } = require('../src/services/stores');
const { hashPassword } = require('../src/services/passwords');
const { SECOND_TENANT } = require('../src/seed/demoData');

/** Creates the tenant, its admin and its sites if they are missing. */
(async () => {
  const pool = createPool(createLogger({ level: 'silent' }));
  await migrate(pool);
  const stores = createStores(pool);
  const { tenant, admin, sites } = SECOND_TENANT;

  const existing = (await stores.tenants.findBySlug(tenant.slug)) || (await stores.tenants.create(tenant));
  if (!(await stores.users.findByUsername(admin.username))) {
    await stores.users.create({ tenantId: existing.id, username: admin.username, passwordHash: await hashPassword(admin.password), role: 'admin' });
    console.log(`created admin ${admin.username} / ${admin.password}`);
  }
  if ((await stores.sites.countForTenant(existing.id)) === 0) {
    for (const site of sites) await stores.sites.create(existing.id, site);
    console.log(`created ${sites.length} sites for ${tenant.name}`);
  }
  console.log(`tenant "${tenant.slug}" ready`);
  await pool.end();
})().catch((err) => {
  console.error(err.message || err.code);
  process.exit(1);
});
