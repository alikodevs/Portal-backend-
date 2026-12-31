const { randomBytes } = require('node:crypto');
const { mkdirSync, writeFileSync } = require('node:fs');
const { dirname, resolve } = require('node:path');
require('dotenv').config();

const staff = process.argv.includes('--staff-mfa');
const file = resolve(staff
  ? process.env.STAFF_MFA_KEY_FILE || '.secrets/staff-mfa.key'
  : process.env.STRIPE_KEY_FILE || '.secrets/stripe.key');
mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
try {
  writeFileSync(file, randomBytes(32).toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
  console.log('Created ' + (staff ? 'staff MFA' : 'billing') + ' key file. Back it up separately from the database.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error('Key file already exists. Refusing to overwrite it.');
  process.exitCode = 1;
}
