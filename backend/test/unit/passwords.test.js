const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verifyPassword } = require('../../src/services/passwords');

test('a password verifies against its own hash only', async () => {
  const hash = await hashPassword('correct horse');
  assert.equal(await verifyPassword('correct horse', hash), true);
  assert.equal(await verifyPassword('wrong horse', hash), false);
});

test('the hash is salted and does not contain the password', async () => {
  const a = await hashPassword('same-password');
  const b = await hashPassword('same-password');
  assert.notEqual(a, b);
  assert.ok(!a.includes('same-password'));
  assert.match(a, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
});

test('a malformed stored hash is rejected, not thrown', async () => {
  assert.equal(await verifyPassword('x', 'plaintext'), false);
  assert.equal(await verifyPassword('x', undefined), false);
});
