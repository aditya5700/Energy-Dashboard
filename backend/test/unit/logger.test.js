const test = require('node:test');
const assert = require('node:assert/strict');
const { createLogger, errorFields } = require('../../src/logger');

/** A logger whose output is collected as parsed objects. */
function capture(level) {
  const lines = [];
  return { lines, logger: createLogger({ write: (line) => lines.push(JSON.parse(line)), level }) };
}

test('each call writes one JSON object with time, level, message and extra fields', () => {
  const { lines, logger } = capture('info');
  logger.info('hello', { id: 'abc', n: 2 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].level, 'info');
  assert.equal(lines[0].msg, 'hello');
  assert.equal(lines[0].id, 'abc');
  assert.match(lines[0].time, /^\d{4}-\d{2}-\d{2}T/);
});

test('levels below the threshold are dropped', () => {
  const { lines, logger } = capture('warn');
  logger.debug('no');
  logger.info('no');
  logger.warn('yes');
  logger.error('yes');
  assert.deepEqual(lines.map((l) => l.level), ['warn', 'error']);
});

test('silent writes nothing', () => {
  const { lines, logger } = capture('silent');
  logger.error('x');
  assert.equal(lines.length, 0);
});

test('errorFields keeps the message, code and stack for logs', () => {
  const fields = errorFields(Object.assign(new Error('boom'), { code: 'E_TEST' }));
  assert.equal(fields.err.message, 'boom');
  assert.equal(fields.err.code, 'E_TEST');
  assert.match(fields.err.stack, /boom/);
});
