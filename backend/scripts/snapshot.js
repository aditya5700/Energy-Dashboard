// Saves real Open-Meteo weather for every site into data/snapshot.json.
// The API falls back to this file when the live service is unreachable, so a demo survives bad wifi.
// Run: npm run snapshot
const fs = require('node:fs/promises');
const path = require('node:path');
const { DEMO_SITES, SECOND_TENANT } = require('../src/seed/demoData');
const { createWeatherProvider, locationKey } = require('../src/services/weatherProvider');
const { addDays, today } = require('../src/lib/dates');

const OUT = path.join(__dirname, '../data/snapshot.json');
const START = '2025-01-01';

// Entry point: fetch every site from Open-Meteo and write the snapshot file.
(async () => {
  // Point the provider at a non-existent snapshot so we only ever write live data.
  const provider = createWeatherProvider({ snapshotPath: path.join(__dirname, 'missing.json') });
  const end = addDays(today(), -1);
  const snapshot = { generatedAt: new Date().toISOString(), start: START, end, locations: {} };

  // Weather depends on location only, so one entry per distinct location covers every tenant.
  const sites = [...DEMO_SITES, ...SECOND_TENANT.sites];
  for (const site of sites) {
    const { rows, source } = await provider.getDaily(site, START, end);
    if (source !== 'live') throw new Error(`Expected live data for ${site.city}, got ${source}`);
    snapshot.locations[locationKey(site)] = rows;
    console.log(`${site.city}: ${rows.length} days (${rows[0]?.date} to ${rows.at(-1)?.date})`);
  }

  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify(snapshot));
  console.log(`Wrote ${OUT}`);
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
