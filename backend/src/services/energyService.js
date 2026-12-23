const { HttpError } = require('../lib/errors');
const { resolveRange } = require('../lib/range');
const { today } = require('../lib/dates');
const model = require('./energyModel');

/** The fields of a site that are safe and useful to send to the browser (no coordinates, tenant id or model internals). */
const publicSite = (site) => ({
  id: site.id,
  name: site.name,
  city: site.city,
  kwp: site.kwp,
  defaultThresholdKwh: model.defaultThreshold(site),
});

/**
 * Shared by the energy and alerts endpoints: resolve the date range, get real weather for it,
 * and convert each weather day into an energy day. Fails with 503 if no source can supply data.
 * The site passed in has already been checked to belong to the caller's tenant.
 */
async function loadDays(provider, site, query, now = new Date()) {
  const range = resolveRange(query, today(now));
  let weather;
  try {
    weather = await provider.getDaily(site, range.start, range.end);
  } catch (err) {
    throw new HttpError(503, `Weather data is unavailable right now (${err.message})`);
  }
  const days = weather.rows.map((w) => model.toEnergyDay(site, w));
  return { range, days, source: weather.source, fetchedAt: weather.fetchedAt };
}

/**
 * Everything the dashboard needs for one site and period: the chart series, the summary
 * (averages, totals, min/max, self-consumption), the range actually covered, and where the data came from.
 * The year view is returned as 12 monthly points; the summary is still computed from the daily rows.
 */
async function getEnergy(provider, site, query, now) {
  const { range, days, source, fetchedAt } = await loadDays(provider, site, query, now);
  const granularity = range.period === 'year' ? 'month' : 'day';

  return {
    site: publicSite(site),
    period: range.period,
    range: {
      requested: range.requested,
      available: days.length ? { start: days[0].date, end: days[days.length - 1].date } : null,
    },
    granularity,
    series: granularity === 'month' ? model.aggregateMonthly(days) : days,
    summary: model.summarize(days),
    meta: {
      source,
      fetchedAt,
      note: 'Generation is modelled from real Open-Meteo irradiance data; consumption is a synthetic load profile.',
    },
  };
}

/**
 * High-consumption days for a site and period. The threshold comes from the request,
 * or falls back to the site's default. Rejects non-numeric or non-positive thresholds with 400.
 */
async function getAlerts(provider, site, query, now) {
  const raw = query.threshold ?? model.defaultThreshold(site);
  const threshold = Number(raw);
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100000) {
    throw new HttpError(400, 'threshold must be a positive number of kWh per day');
  }
  const { range, days, source } = await loadDays(provider, site, query, now);
  const alerts = model.findAlerts(days, threshold);
  return {
    siteId: site.id,
    thresholdKwh: threshold,
    range: { start: range.start, end: range.end },
    daysChecked: days.length,
    count: alerts.length,
    alerts,
    meta: { source },
  };
}

module.exports = { publicSite, getEnergy, getAlerts };
