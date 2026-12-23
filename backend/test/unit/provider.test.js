const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createWeatherProvider } = require('../../src/services/weatherProvider');

const site = { latitude: 19.076, longitude: 72.8777 }; // Mumbai, present in the bundled snapshot
const snapshotPath = path.join(__dirname, '../../data/snapshot.json');

const okResponse = (dates) => ({
  ok: true,
  json: async () => ({
    daily: {
      time: dates,
      shortwave_radiation_sum: dates.map(() => 15),
      temperature_2m_mean: dates.map(() => 28),
    },
  }),
});

test('live data is used first, then served from cache', async () => {
  let calls = 0;
  const provider = createWeatherProvider({
    now: () => new Date('2026-12-23T00:00:00Z'),
    fetchImpl: async () => {
      calls += 1;
      return okResponse(['2026-03-01', '2026-03-02']);
    },
  });
  const first = await provider.getDaily(site, '2026-03-01', '2026-03-02');
  const second = await provider.getDaily(site, '2026-03-01', '2026-03-02');
  assert.equal(first.source, 'live');
  assert.equal(second.source, 'cache');
  assert.equal(calls, 1);
  assert.equal(first.rows.length, 2);
});

test('rows with missing values are dropped', async () => {
  const provider = createWeatherProvider({
    now: () => new Date('2026-12-23T00:00:00Z'),
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        daily: { time: ['2026-03-01', '2026-03-02'], shortwave_radiation_sum: [10, null], temperature_2m_mean: [25, 25] },
      }),
    }),
  });
  const { rows } = await provider.getDaily(site, '2026-03-01', '2026-03-02');
  assert.deepEqual(rows.map((r) => r.date), ['2026-03-01']);
});

test('falls back to the saved snapshot when the live service fails', async () => {
  const provider = createWeatherProvider({
    snapshotPath,
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  const result = await provider.getDaily(site, '2026-03-01', '2026-03-07');
  assert.equal(result.source, 'snapshot');
  assert.equal(result.rows.length, 7);
  assert.equal(provider.state.lastSource, 'snapshot');
});

test('with no live service and no snapshot, the error is surfaced', async () => {
  const provider = createWeatherProvider({
    snapshotPath: path.join(__dirname, 'does-not-exist.json'),
    fetchImpl: async () => ({ ok: false, status: 500 }),
  });
  await assert.rejects(() => provider.getDaily(site, '2026-03-01', '2026-03-07'), /500/);
});

test('ping reports failure without throwing', async () => {
  const provider = createWeatherProvider({
    fetchImpl: async () => {
      throw new Error('boom');
    },
  });
  const result = await provider.ping();
  assert.equal(result.ok, false);
  assert.match(result.error, /boom/);
});
