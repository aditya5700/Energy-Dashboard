const service = require('./energyService');

/**
 * Looks at one site's last 7 complete days and records an alert event for every day above the site's threshold.
 * Uses exactly the same rule as the on-screen alerts (getAlerts), so the bell and the dashboard can never disagree.
 * Returns how many days were checked, how many were over the threshold, and how many alerts are new.
 */
async function evaluateSite({ provider, stores, site, now }) {
  const result = await service.getAlerts(provider, site, { period: 'week', threshold: site.alertThresholdKwh }, now);
  let created = 0;
  for (const alert of result.alerts) {
    if (await stores.alertEvents.upsert(site.tenantId, site.id, alert)) created += 1;
  }
  return { siteId: site.id, daysChecked: result.daysChecked, over: result.count, created };
}

/**
 * Evaluates a list of sites. One site failing (for example the weather service is down) is reported and skipped,
 * so it cannot stop the others from being checked.
 */
async function evaluateSites({ provider, stores, logger, sites, now }) {
  const summary = { sites: sites.length, checked: 0, failed: 0, created: 0 };
  for (const site of sites) {
    try {
      const r = await evaluateSite({ provider, stores, site, now });
      summary.checked += 1;
      summary.created += r.created;
      if (r.created) logger.info('alerts raised', { tenant: site.tenantId, site: site.id, created: r.created, over: r.over });
    } catch (err) {
      summary.failed += 1;
      logger.warn('alert check failed for site', { tenant: site.tenantId, site: site.id, err: err.message });
    }
  }
  return summary;
}

module.exports = { evaluateSite, evaluateSites };
