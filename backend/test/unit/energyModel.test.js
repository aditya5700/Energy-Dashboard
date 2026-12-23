const test = require('node:test');
const assert = require('node:assert/strict');
const { toEnergyDay, summarize, aggregateMonthly, findAlerts } = require('../../src/services/energyModel');
const { resolveRange } = require('../../src/lib/range');

const site = { id: 't', kwp: 10, baseLoadKwh: 20, coolingKwhPerDegC: 1 };

test('generation = irradiance kWh/m2 x kWp x performance ratio', () => {
  // 18 MJ/m2 = 5 kWh/m2; 5 x 10 kWp x 0.75 = 37.5
  const day = toEnergyDay(site, { date: '2026-03-04', radiationMj: 18, tempC: 20 });
  assert.equal(day.generationKwh, 37.5);
});

test('no cooling load at or below 24 C, extra load above it', () => {
  const cool = toEnergyDay(site, { date: '2026-03-04', radiationMj: 10, tempC: 20 });
  const hot = toEnergyDay(site, { date: '2026-03-04', radiationMj: 10, tempC: 34 });
  assert.ok(Math.abs(hot.consumptionKwh - cool.consumptionKwh - 10) < 0.02);
});

test('export is the surplus, never negative', () => {
  const sunny = toEnergyDay(site, { date: '2026-03-04', radiationMj: 25, tempC: 25 });
  assert.equal(sunny.exportKwh, Math.round((sunny.generationKwh - sunny.consumptionKwh) * 100) / 100);
  const dark = toEnergyDay(site, { date: '2026-03-04', radiationMj: 0, tempC: 25 });
  assert.equal(dark.exportKwh, 0);
});

test('the same site and date always give the same numbers', () => {
  const w = { date: '2026-05-05', radiationMj: 15, tempC: 30 };
  assert.deepEqual(toEnergyDay(site, w), toEnergyDay(site, w));
});

const days = [
  { date: '2026-01-01', generationKwh: 10, consumptionKwh: 20, exportKwh: 0 },
  { date: '2026-01-02', generationKwh: 30, consumptionKwh: 20, exportKwh: 10 },
  { date: '2026-02-01', generationKwh: 20, consumptionKwh: 30, exportKwh: 0 },
];

test('summary averages, min and max', () => {
  const s = summarize(days);
  assert.equal(s.days, 3);
  assert.equal(s.average.generationKwh, 20);
  assert.equal(s.average.consumptionKwh, 23.33);
  assert.equal(s.average.exportKwh, 3.33);
  assert.deepEqual(s.daily.generationMax, { value: 30, date: '2026-01-02' });
  assert.deepEqual(s.daily.consumptionMin, { value: 20, date: '2026-01-01' });
  // used on site: 10 + 20 + 20 = 50 of 60 generated
  assert.equal(s.selfConsumptionPct, 83.3);
});

test('summary of no days is zeros, not NaN', () => {
  const s = summarize([]);
  assert.equal(s.average.generationKwh, 0);
  assert.equal(s.daily.generationMax, null);
});

test('monthly aggregation sums per calendar month', () => {
  const months = aggregateMonthly(days);
  assert.equal(months.length, 2);
  assert.equal(months[0].generationKwh, 40);
  assert.equal(months[0].days, 2);
});

test('alerts flag days above the threshold, newest first, with severity', () => {
  const alerts = findAlerts(days, 18);
  assert.deepEqual(alerts.map((a) => a.date), ['2026-02-01', '2026-01-02', '2026-01-01']);
  assert.equal(alerts[0].severity, 'critical'); // 30 > 18 x 1.25
  assert.equal(alerts[1].severity, 'warning'); // 20 <= 22.5
  assert.equal(findAlerts(days, 100).length, 0);
});

test('range: week ends yesterday and spans 7 days', () => {
  const r = resolveRange({ period: 'week' }, '2026-12-23');
  assert.deepEqual([r.start, r.end], ['2026-12-16', '2026-12-22']);
});

test('range: current month is clamped to yesterday but remembers the full month', () => {
  const r = resolveRange({ period: 'month' }, '2026-12-23');
  assert.equal(r.end, '2026-12-22');
  assert.deepEqual(r.requested, { start: '2026-12-01', end: '2026-12-31' });
});

test('range: a past month is complete', () => {
  assert.equal(resolveRange({ period: 'month', month: '2026-02' }, '2026-12-23').end, '2026-02-28');
});

test('range rejects bad input', () => {
  assert.throws(() => resolveRange({ period: 'decade' }, '2026-12-23'), /period/);
  assert.throws(() => resolveRange({ period: 'month', month: '2026-13' }, '2026-12-23'), /YYYY-MM/);
  assert.throws(() => resolveRange({ period: 'month', month: '2027-01' }, '2026-12-23'), /no complete days/);
  assert.throws(() => resolveRange({ period: 'year', year: '1999' }, '2026-12-23'), /year/);
});
