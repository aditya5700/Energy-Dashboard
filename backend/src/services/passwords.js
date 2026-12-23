const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);
const KEY_LENGTH = 64;

/**
 * Hashes a password with scrypt and a fresh random salt (built into Node, no extra dependency).
 * Stored as "scrypt:<salt>:<hash>" in hex. The same password gives a different string every time.
 */
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

/**
 * Checks a password against a stored hash. Re-hashes with the stored salt and compares in constant
 * time, so the comparison does not leak how much of the hash matched. A malformed stored value returns false.
 */
async function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = String(stored).split(':');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

module.exports = { hashPassword, verifyPassword };
