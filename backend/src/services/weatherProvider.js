const fs = require('node:fs/promises');
const path = require('node:path');
const config = require('../config');
const { addDays, today: todayIso, min } = require('../lib/dates');

const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
// Daily total solar radiation (MJ/m2) and mean temperature (C): all the model needs.
const DAILY = 'shortwave_radiation_sum,temperature_2m_mean';
// The archive endpoint lags by a few days; the forecast endpoint's "past days" covers the gap.
const ARCHIVE_LAG_DAYS = 6;
const SNAPSHOT_PATH = path.join(__dirname, '../../data/snapshot.json');

/**
 * Weather depends only on where a site is, not on who owns it, so the cache and the snapshot are keyed by
 * location (rounded to ~100 m). Two tenants with the same location share one fetch. Weather is public data, so this is safe.
 */
const locationKey = (site) => `${site.latitude.toFixed(3)},${site.longitude.toFixed(3)}`;

/**
 * Open-Meteo returns columns (one array per field). This turns them into one object per day
 * and drops days where a value is missing (null).
 */
function toRows(json) {
  const d = json.daily;
  return d.time
    .map((date, i) => ({ date, radiationMj: d.shortwave_radiation_sum[i], tempC: d.temperature_2m_mean[i] }))
    .filter((r) => r.radiationMj != null && r.tempC != null);
}

/**
 * Daily weather for a site, from the best source available:
 *   fresh cache -> live Open-Meteo call -> stale cache -> bundled snapshot file.
 * The source is returned so the UI can be honest about where the numbers came from.
 * `fetchImpl`, `now` and `snapshotPath` are injectable so tests run without the network.
 */
function createWeatherProvider({ fetchImpl = fetch, now = () => new Date(), snapshotPath = SNAPSHOT_PATH } = {}) {
  const cache = new Map(); // key "location|start|end" -> { rows, at }
  const state = { lastSource: null }; // read by /api/health
  let snapshotPromise = null;

  /** GET a URL and parse JSON, with a timeout so a slow upstream cannot hang the request. */
  async function getJson(url) {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(config.upstreamTimeoutMs) });
    if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
    return res.json();
  }

  /** Query string shared by both Open-Meteo endpoints. */
  const query = (site) => `latitude=${site.latitude}&longitude=${site.longitude}&daily=${DAILY}&timezone=auto`;

  /**
   * Calls Open-Meteo for a date range. Older days come from the archive endpoint; the most recent
   * days (inside the archive's lag) come from the forecast endpoint. The two results are joined.
   */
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

  /** Reads data/snapshot.json once and remembers it. Resolves to null if the file is missing. */
  function loadSnapshot() {
    snapshotPromise ||= fs.readFile(snapshotPath, 'utf8').then(JSON.parse).catch(() => null);
    return snapshotPromise;
  }

  /** Slices the saved snapshot to the requested range. Returns null if the site's location is not in it. */
  async function fromSnapshot(site, start, end) {
    const snap = await loadSnapshot();
    const rows = snap?.locations?.[locationKey(site)];
    if (!rows) return null;
    return { rows: rows.filter((r) => r.date >= start && r.date <= end), fetchedAt: snap.generatedAt };
  }

  /**
   * Main entry point. Returns { rows, source, fetchedAt } where source is 'live', 'cache' or 'snapshot'.
   * Throws only if every source fails.
   */
  async function getDaily(site, start, end) {
    const key = `${locationKey(site)}|${start}|${end}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < config.cacheTtlMs) {
      return { rows: hit.rows, source: 'cache', fetchedAt: new Date(hit.at).toISOString() };
    }

    try {
      const rows = await fetchLive(site, start, end);
      cache.set(key, { rows, at: Date.now() });
      state.lastSource = 'live';
      return { rows, source: 'live', fetchedAt: new Date().toISOString() };
    } catch (err) {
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

  /** Lightweight upstream probe for the health check. Never throws; returns { ok, latencyMs, error? }. */
  async function ping() {
    const started = Date.now();
    try {
      await getJson(`${FORECAST_URL}?latitude=0&longitude=0&daily=temperature_2m_mean&forecast_days=1`);
      return { ok: true, latencyMs: Date.now() - started };
    } catch (err) {
      return { ok: false, latencyMs: Date.now() - started, error: err.message };
    }
  }

  /** Whether the offline snapshot file exists, and when it was made. Used by the health check. */
  async function snapshotInfo() {
    const snap = await loadSnapshot();
    return snap ? { available: true, generatedAt: snap.generatedAt } : { available: false };
  }

  return { getDaily, ping, snapshotInfo, state };
}

module.exports = { createWeatherProvider, locationKey };
