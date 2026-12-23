// All dates are plain 'YYYY-MM-DD' strings, handled in UTC so results do not depend on the server's timezone.
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const toIso = (date) => date.toISOString().slice(0, 10);
const parse = (iso) => new Date(`${iso}T00:00:00Z`);

const addDays = (iso, days) => {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
};

const today = (now = new Date()) => toIso(now);

const lastDayOfMonth = (year, month) => toIso(new Date(Date.UTC(year, month, 0)));

const isWeekend = (iso) => [0, 6].includes(parse(iso).getUTCDay());

const min = (a, b) => (a < b ? a : b);

module.exports = { ISO, toIso, parse, addDays, today, lastDayOfMonth, isWeekend, min };
