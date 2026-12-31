const { readFileSync } = require('node:fs');
const { parse } = require('dotenv');
const { Client } = require('pg');

// CI publishes a disposable PostgreSQL container on a random loopback port.
exports.testDatabase = function testDatabase() {
  const { STRIPE_TEST_DB_PORT: port, STRIPE_TEST_DB_PASSWORD: password } = process.env;
  if (Boolean(port) !== Boolean(password)) throw Error('Provide both Stripe test database settings');
  return new Client({
    host: '127.0.0.1',
    port: Number(port || 56458),
    database: 'serawitlaw_shared',
    user: 'postgres',
    password: password || parse(readFileSync('.secrets/stripe-local.env')).LOCAL_DB_PASSWORD,
  });
};
