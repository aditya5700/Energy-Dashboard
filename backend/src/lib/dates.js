// All dates in this app are plain 'YYYY-MM-DD' strings handled in UTC, so results never depend on
// the server's timezone. Because the format is zero-padded, strings compare correctly with < and >.

/** Date object -> 'YYYY-MM-DD'. */
const toIso = (date) => date.toISOString().slice(0, 10);

/** 'YYYY-MM-DD' -> Date at midnight UTC. */
const parse = (iso) => new Date(`${iso}T00:00:00Z`);

/** Returns the date `days` days after `iso` (negative goes back). Handles month and year rollover. */
const addDays = (iso, days) => {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
};

/** Today's date as 'YYYY-MM-DD'. `now` is injectable so tests can fix the date. */
const today = (now = new Date()) => toIso(now);

/** Last calendar day of a month. Day 0 of the next month is the last day of this one. `month` is 1-12. */
const lastDayOfMonth = (year, month) => toIso(new Date(Date.UTC(year, month, 0)));

/** True for Saturday and Sunday. */
const isWeekend = (iso) => [0, 6].includes(parse(iso).getUTCDay());

/** The earlier of two date strings. */
const min = (a, b) => (a < b ? a : b);

module.exports = { addDays, today, lastDayOfMonth, isWeekend, min };
