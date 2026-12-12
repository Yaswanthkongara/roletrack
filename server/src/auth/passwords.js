import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
const keyLength = 64;
const saltLength = 16;
// This is one of OWASP's recommended scrypt work factors.
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const hashFormat = /^([a-f0-9]{32}):([a-f0-9]{128})$/;

export async function hashPassword(password) {
  const salt = randomBytes(saltLength);
  const key = await deriveKey(password, salt, keyLength, options);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  const match = hashFormat.exec(storedHash ?? '');
  // Perform the same derivation even when no account matches the email.
  const salt = match ? Buffer.from(match[1], 'hex') : Buffer.alloc(saltLength);
  const expected = match ? Buffer.from(match[2], 'hex') : Buffer.alloc(keyLength);
  const actual = await deriveKey(password, salt, keyLength, options);
  return timingSafeEqual(actual, expected) && Boolean(match);
}
