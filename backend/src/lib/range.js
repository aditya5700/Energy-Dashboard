const { HttpError } = require('./errors');
const { addDays, lastDayOfMonth, min } = require('./dates');

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/; // YYYY-MM
const YEAR = /^\d{4}$/;
const MIN_YEAR = 2015;

/**
 * Turns the request's (period, month, year) into a concrete date range.
 *   week  = the 7 complete days ending yesterday
 *   month = the chosen month (default: current month)
 *   year  = the chosen year (default: current year)
 * The end is clamped to yesterday because today's weather is not complete yet.
 * `requested` keeps the full range asked for, so the UI can say "data runs through 22 Dec".
 * Throws HttpError(400) for bad input.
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
