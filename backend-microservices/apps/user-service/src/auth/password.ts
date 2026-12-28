import { pbkdf2, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { compare } from 'bcrypt';

const derive = promisify(pbkdf2);

// Older Sequelize records are upgraded after the owner signs in successfully.
export async function verifyStoredPassword(password: string, stored: string) {
  if (!password || !stored) return false;
  if (stored.startsWith('$2')) return compare(password, stored);
  const legacy = /^(?:([a-f0-9]{32}):)?([a-f0-9]{128})$/i.exec(stored);
  if (!legacy) return false;
  const [, salt, hex] = legacy;
  const key = await derive(password, salt || 'serawit_salt', salt ? 100000 : 1000, 64, 'sha512');
  return timingSafeEqual(key, Buffer.from(hex, 'hex'));
}
