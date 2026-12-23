const { HttpError } = require('./errors');
const { addDays, lastDayOfMonth, min } = require('./dates');

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const YEAR = /^\d{4}$/;
const MIN_YEAR = 2015;

/**
 * Turns the query (period, month, year) into a date range.
 * The end is clamped to yesterday because today's weather is not complete yet.
 * `requested` keeps the full range the user asked for so the UI can say "data available through ...".
 */
function resolveRange(query, today) {
  const period = query.period || 'week';
  const yesterday = addDays(today, -1);
  let start;
  let requestedEnd;

  if (period === 'week') {
    requestedEnd = yesterday;
    start = addDays(yesterday, -6);
  } else if (period === 'month') {
    const value = query.month || today.slice(0, 7);
    const m = MONTH.exec(value);
    if (!m) throw new HttpError(400, 'month must look like YYYY-MM');
    start = `${value}-01`;
    requestedEnd = lastDayOfMonth(Number(m[1]), Number(m[2]));
  } else if (period === 'year') {
    const value = query.year || today.slice(0, 4);
    if (!YEAR.test(value) || Number(value) < MIN_YEAR) {
      throw new HttpError(400, `year must be a 4-digit year from ${MIN_YEAR}`);
    }
    start = `${value}-01-01`;
    requestedEnd = `${value}-12-31`;
  } else {
    throw new HttpError(400, 'period must be week, month or year');
  }

  if (start > yesterday) throw new HttpError(400, 'That period has no complete days yet');

  return {
    period,
    start,
    end: min(requestedEnd, yesterday),
    requested: { start, end: requestedEnd },
  };
}

module.exports = { resolveRange };
