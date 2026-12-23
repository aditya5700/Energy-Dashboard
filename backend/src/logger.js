// Structured logging: one JSON object per line, so tools (Splunk, GCP Logs, Azure Monitor, jq) can search and filter it.

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * Builds a logger. `write` receives one JSON line per call (injectable so tests can capture output);
 * `level` is the minimum level to emit (debug, info, warn, error or silent).
 */
function createLogger({ write = (line) => process.stdout.write(`${line}\n`), level = process.env.LOG_LEVEL || 'info' } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;

  /** Emits one line if `lvl` is at or above the threshold. Extra `fields` become top-level keys. */
  const log = (lvl, msg, fields = {}) => {
    if (LEVELS[lvl] < threshold) return;
    write(JSON.stringify({ time: new Date().toISOString(), level: lvl, msg, ...fields }));
  };

  return {
    debug: (msg, fields) => log('debug', msg, fields),
    info: (msg, fields) => log('info', msg, fields),
    warn: (msg, fields) => log('warn', msg, fields),
    error: (msg, fields) => log('error', msg, fields),
  };
}

/** Turns an Error into loggable fields. Stack traces go to logs only, never to API clients. */
const errorFields = (err) => ({ err: { name: err?.name, message: err?.message, code: err?.code, stack: err?.stack } });

module.exports = { createLogger, errorFields, logger: createLogger() };
