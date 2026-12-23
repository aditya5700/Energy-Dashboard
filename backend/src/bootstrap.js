const config = require('./config');
const { hashPassword } = require('./services/passwords');
const { DEMO_TENANT, DEMO_SITES } = require('./seed/demoData');

/**
 * Makes sure a fresh or upgraded database is usable. Migration 002 always creates the default "demo" tenant,
 * so here we only add what is missing: the first admin (if there are no users at all) and the demo sites
 * (if the demo tenant has none). Safe to run on every start.
 */
async function bootstrap({ stores, logger }) {
  const tenant = await stores.tenants.findBySlug(DEMO_TENANT.slug);

  if ((await stores.users.count()) === 0) {
    await stores.users.create({
      tenantId: tenant.id,
      username: config.admin.username,
      passwordHash: await hashPassword(config.admin.password),
      role: 'admin',
    });
    logger.info('created first admin', { username: config.admin.username, tenant: tenant.slug });
  }

  if ((await stores.sites.countForTenant(tenant.id)) === 0) {
    for (const site of DEMO_SITES) await stores.sites.create(tenant.id, site);
    logger.info('seeded demo sites', { tenant: tenant.slug, count: DEMO_SITES.length });
  }

  const purged = await stores.refreshTokens.purgeExpired();
  if (purged) logger.info('purged expired refresh tokens', { count: purged });
}

module.exports = { bootstrap };
