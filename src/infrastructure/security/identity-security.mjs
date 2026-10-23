import { argon2, createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isAcceptablePassword } from '../../domain/identity/identity.ts';

const prefix = '$argon2id$v=19$m=19456,t=2,p=1$';
const encodedHash = /^\$argon2id\$v=19\$m=19456,t=2,p=1\$([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/;
const base64 = (bytes) => bytes.toString('base64').replaceAll('=', '');
const derive = (password, salt) => new Promise((resolve, reject) => {
  argon2('argon2id', { message: Buffer.from(password, 'utf8'), nonce: salt,
    parallelism: 1, memory: 19456, passes: 2, tagLength: 32 },
  (error, result) => error ? reject(error) : resolve(result));
});

export async function hashPassword(password) {
  if (!isAcceptablePassword(password)) throw new Error('invalid_password');
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return prefix + base64(salt) + '$' + base64(hash);
}

export async function verifyPassword(password, hash) {
  if (!isAcceptablePassword(password) || typeof hash !== 'string') return false;
  const parts = encodedHash.exec(hash);
  if (!parts) return false;
  const salt = Buffer.from(parts[1], 'base64');
  const expected = Buffer.from(parts[2], 'base64');
  if (base64(salt) !== parts[1] || base64(expected) !== parts[2]) return false;
  return timingSafeEqual(await derive(password, salt), expected);
}

export function sessionDigest(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const bytes = Buffer.from(token, 'base64url');
  if (bytes.length !== 32 || bytes.toString('base64url') !== token) return null;
  return createHash('sha256').update(bytes).digest('hex');
}

export function createSessionToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, digest: sessionDigest(token) };
}

export const identitySecurity = {
  hashPassword, verifyPassword, createSessionToken, sessionDigest,
  generateTemporaryPassword: () => randomBytes(24).toString('base64url'),
  randomId: randomUUID,
};
