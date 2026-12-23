const pkg = require('../package.json');

const num = (value, fallback) => {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) ? n : fallback;
};

module.exports = {
  port: num(process.env.PORT, 3000),
  version: pkg.version,
  // Demo credentials. Override with env vars; never reuse these anywhere real.
  admin: {
    username: process.env.ADMIN_USER || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  tokenTtl: '8h',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:4200,http://localhost:4300').split(','),
  // Weather cache lifetime. Open-Meteo daily values for past days do not change.
  cacheTtlMs: num(process.env.CACHE_TTL_MS, 30 * 60 * 1000),
  // Share of nameplate output a real rooftop array delivers (inverter, wiring, soiling, temperature losses).
  performanceRatio: 0.75,
  upstreamTimeoutMs: num(process.env.UPSTREAM_TIMEOUT_MS, 6000),
};
