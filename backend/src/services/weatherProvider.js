const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('../config');
const { addDays, today: todayIso, min } = require('../lib/dates');

const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const DAILY = 'shortwave_radiation_sum,temperature_2m_mean';
// The archive endpoint lags by a few days; the forecast endpoint's "past days" covers the gap.
const ARCHIVE_LAG_DAYS = 6;
const SNAPSHOT_PATH = path.join(__dirname, '../../data/snapshot.json');

function toRows(json) {
  const d = json.daily;
  return d.time
    .map((date, i) => ({ date, radiationMj: d.shortwave_radiation_sum[i], tempC: d.temperature_2m_mean[i] }))
    .filter((r) => r.radiationMj != null && r.tempC != null);
}

/**
 * Daily weather for a site, from the best source available:
 *   live Open-Meteo call -> fresh cache -> stale cache -> bundled snapshot.
 * The source is returned so the UI can be honest about where the numbers came from.
 */
function createWeatherProvider({ fetchImpl = fetch, now = () => new Date(), snapshotPath = SNAPSHOT_PATH } = {}) {
  const cache = new Map();
  const state = { lastSource: null, lastError: null, lastOkAt: null };
  let snapshotPromise = null;

  async function getJson(url) {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(config.upstreamTimeoutMs) });
    if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
    return res.json();
  }

  const query = (site) => `latitude=${site.latitude}&longitude=${site.longitude}&daily=${DAILY}&timezone=auto`;

  async function fetchLive(site, start, end) {
    const archiveEnd = addDays(todayIso(now()), -ARCHIVE_LAG_DAYS);
    const rows = [];
    if (start <= archiveEnd) {
      const url = `${ARCHIVE_URL}?${query(site)}&start_date=${start}&end_date=${min(end, archiveEnd)}`;
      rows.push(...toRows(await getJson(url)));
    }
    if (end > archiveEnd) {
      const url = `${FORECAST_URL}?${query(site)}&past_days=${ARCHIVE_LAG_DAYS + 4}&forecast_days=1`;
      const recent = toRows(await getJson(url)).filter((r) => r.date > archiveEnd && r.date >= start && r.date <= end);
      rows.push(...recent);
    }
    return rows;
  }

  function loadSnapshot() {
    snapshotPromise ||= fs.readFile(snapshotPath, 'utf8').then(JSON.parse).catch(() => null);
    return snapshotPromise;
  }

  async function fromSnapshot(site, start, end) {
    const snap = await loadSnapshot();
    const rows = snap?.sites?.[site.id];
    if (!rows) return null;
    return { rows: rows.filter((r) => r.date >= start && r.date <= end), fetchedAt: snap.generatedAt };
  }

  async function getDaily(site, start, end) {
    const key = `${site.id}|${start}|${end}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < config.cacheTtlMs) {
      return { rows: hit.rows, source: 'cache', fetchedAt: new Date(hit.at).toISOString() };
    }

    try {
      const rows = await fetchLive(site, start, end);
      cache.set(key, { rows, at: Date.now() });
      Object.assign(state, { lastSource: 'live', lastError: null, lastOkAt: new Date().toISOString() });
      return { rows, source: 'live', fetchedAt: new Date().toISOString() };
    } catch (err) {
      state.lastError = err.message;
      if (hit) {
        state.lastSource = 'cache';
        return { rows: hit.rows, source: 'cache', fetchedAt: new Date(hit.at).toISOString() };
      }
      const snap = await fromSnapshot(site, start, end);
      if (snap && snap.rows.length) {
        state.lastSource = 'snapshot';
        return { rows: snap.rows, source: 'snapshot', fetchedAt: snap.fetchedAt };
      }
      throw err;
    }
  }

  /** Lightweight upstream probe for the health check. Never throws. */
  async function ping() {
    const started = Date.now();
    try {
      await getJson(`${FORECAST_URL}?latitude=0&longitude=0&daily=temperature_2m_mean&forecast_days=1`);
      return { ok: true, latencyMs: Date.now() - started };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - started, error: err.message };
    }
  }

  async function snapshotInfo() {
    const snap = await loadSnapshot();
    return snap ? { available: true, generatedAt: snap.generatedAt } : { available: false };
  }

  return { getDaily, ping, snapshotInfo, state };
}

module.exports = { createWeatherProvider, SNAPSHOT_PATH };
