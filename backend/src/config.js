const pkg = require('../package.json');

/** Reads a numeric setting from an environment variable, falling back when it is missing or not a number. */
const num = (value, fallback) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) ? n : fallback;
};

const production = process.env.NODE_ENV === 'production';

const DEV_JWT_SECRET = 'dev-only-secret-change-me';

// Refuse to start in production with the well-known development secret: anyone could forge tokens with it.
if (production && (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEV_JWT_SECRET)) {
  throw new Error('JWT_SECRET must be set to a long random value when NODE_ENV=production');
}

module.exports = {
  port: num(process.env.PORT, 3000),
  version: pkg.version,
  production,
  // PostgreSQL connection. 'npm run db:local' starts a matching local server.
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/energy',
  // The first admin of the default tenant, created only when there are no users. Override with env vars; never reuse these anywhere real.
  admin: {
    username: process.env.ADMIN_USER || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },
  jwtSecret: process.env.JWT_SECRET || DEV_JWT_SECRET,
  // Access token: short-lived, kept in the browser's memory only. Refresh token: long-lived, httpOnly cookie, rotated on every use.
  accessTokenTtlSeconds: num(process.env.ACCESS_TOKEN_TTL_SECONDS, 15 * 60),
  refreshTtlMs: num(process.env.REFRESH_TTL_MS, 7 * 24 * 60 * 60 * 1000),
  // A refresh token reused within this window is treated as two tabs racing, not as theft.
  refreshReuseGraceMs: num(process.env.REFRESH_REUSE_GRACE_MS, 10 * 1000),
  refreshCookieName: 'refresh_token',
  // Secure cookies need HTTPS. Browsers also accept them on localhost, but plain-HTTP setups can turn this off.
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : production,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:4200,http://localhost:4300').split(','),
  // How often the background worker checks every site against its threshold.
  alertIntervalMs: num(process.env.ALERT_INTERVAL_MS, 60 * 60 * 1000),
  // Weather cache lifetime. Open-Meteo daily values for past days do not change.
  cacheTtlMs: num(process.env.CACHE_TTL_MS, 30 * 60 * 1000),
  // Share of nameplate output a real rooftop array delivers (inverter, wiring, soiling, temperature losses).
  performanceRatio: 0.75,
  upstreamTimeoutMs: num(process.env.UPSTREAM_TIMEOUT_MS, 6000),
};
