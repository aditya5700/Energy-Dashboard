const { isWeekend } = require('../lib/dates');
const config = require('../config');

/** Rounds to a fixed number of decimals and returns a number (not a string). */
const round = (n, digits = 2) => Number(n.toFixed(digits));

/**
 * Stable pseudo-random number in [0, 1) from a string (FNV-1a hash).
 * The same site and date always give the same value, so the demo data never changes between reloads.
 */
function hash01(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * One day of energy for one site, built from one day of real weather.
 *  generation  = irradiance (kWh/m2) x installed kWp x performance ratio
 *  consumption = base load, a little higher on weekends, plus cooling load on hot days, plus small stable noise
 *  export      = whatever generation is left after the site's own use (never negative)
 * 1 MJ = 1/3.6 kWh, so a day's irradiance in MJ/m2 divided by 3.6 equals peak sun hours.
 */
function toEnergyDay(site, weather) {
  const sunHours = weather.radiationMj / 3.6;
  const generation = sunHours * site.kwp * config.performanceRatio;

  const weekendFactor = isWeekend(weather.date) ? 1.1 : 1;
  const cooling = Math.max(0, weather.tempC - 24) * site.coolingKwhPerDegC;
  const noise = (hash01(`${site.id}:${weather.date}`) - 0.5) * 0.2 * site.baseLoadKwh;
  const consumption = site.baseLoadKwh * weekendFactor + cooling + noise;

  return {
    date: weather.date,
    generationKwh: round(generation),
    consumptionKwh: round(consumption),
    exportKwh: round(Math.max(generation - consumption, 0)),
  };
}

/** Sum of one numeric field across a list of days. */
const sum = (days, key) => days.reduce((total, d) => total + d[key], 0);

/**
 * The day with the lowest or highest value of `key`, as { value, date }.
 * `pick(a, b)` returns true when a should replace b (use < for minimum, > for maximum).
 * Returns null for an empty list.
 */
function extreme(days, key, pick) {
  const best = days.reduce((acc, d) => (acc === null || pick(d[key], acc[key]) ? d : acc), null);
  return best ? { value: best[key], date: best.date } : null;
}

/**
 * Averages, totals, daily minimum/maximum and self-consumption over a list of energy days.
 * Averages are per day: total divided by the number of days that have data.
 * Self-consumption = share of generated energy used on site (min of generation and consumption each day).
 */
function summarize(days) {
  const n = days.length;
  const avg = (key) => (n ? round(sum(days, key) / n) : 0);
  const total = (key) => round(sum(days, key));
  const totalGeneration = sum(days, 'generationKwh');
  const selfUsed = days.reduce((t, d) => t + Math.min(d.generationKwh, d.consumptionKwh), 0);

  return {
    days: n,
    average: {
      consumptionKwh: avg('consumptionKwh'),
      generationKwh: avg('generationKwh'),
      exportKwh: avg('exportKwh'),
    },
    total: {
      consumptionKwh: total('consumptionKwh'),
      generationKwh: total('generationKwh'),
      exportKwh: total('exportKwh'),
    },
    daily: {
      consumptionMin: extreme(days, 'consumptionKwh', (a, b) => a < b),
      consumptionMax: extreme(days, 'consumptionKwh', (a, b) => a > b),
      generationMin: extreme(days, 'generationKwh', (a, b) => a < b),
      generationMax: extreme(days, 'generationKwh', (a, b) => a > b),
    },
    selfConsumptionPct: totalGeneration > 0 ? round((selfUsed / totalGeneration) * 100, 1) : 0,
  };
}

/** Sums daily values into calendar months. The year view charts these 12 points instead of 365. */
function aggregateMonthly(days) {
  const months = new Map();
  for (const d of days) {
    const key = d.date.slice(0, 7);
    const m = months.get(key) || { date: `${key}-01`, generationKwh: 0, consumptionKwh: 0, exportKwh: 0, days: 0 };
    m.generationKwh += d.generationKwh;
    m.consumptionKwh += d.consumptionKwh;
    m.exportKwh += d.exportKwh;
    m.days += 1;
    months.set(key, m);
  }
  return [...months.values()].map((m) => ({
    ...m,
    generationKwh: round(m.generationKwh),
    consumptionKwh: round(m.consumptionKwh),
    exportKwh: round(m.exportKwh),
  }));
}

/** Days where consumption is above the threshold, newest first. Over 125% of the threshold is "critical". */
function findAlerts(days, thresholdKwh) {
  return days
    .filter((d) => d.consumptionKwh > thresholdKwh)
    .map((d) => ({
      date: d.date,
      consumptionKwh: d.consumptionKwh,
      thresholdKwh,
      excessKwh: round(d.consumptionKwh - thresholdKwh),
      severity: d.consumptionKwh > thresholdKwh * 1.25 ? 'critical' : 'warning',
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The site's default alert level (kWh per day), chosen near its 85th-percentile day. */
const defaultThreshold = (site) => site.alertThresholdKwh;

module.exports = { toEnergyDay, summarize, aggregateMonthly, findAlerts, defaultThreshold };
