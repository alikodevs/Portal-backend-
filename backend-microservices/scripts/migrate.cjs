const { Client } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
require('dotenv').config();

async function migrate() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || new URL(url).pathname !== '/serawitlaw_shared')
    throw Error('Expected MIGRATION_DATABASE_URL targeting serawitlaw_shared');
  const db = new Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT pg_advisory_xact_lock(hashtext('serawitlaw:migrations'))");
    await db.query('CREATE SCHEMA IF NOT EXISTS app');
    await db.query('SET LOCAL search_path TO app');
    await db.query(
      'CREATE TABLE IF NOT EXISTS schema_history(name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz DEFAULT now())',
    );
    const dir = path.join(__dirname, '../infra/migrations');
    for (const name of fs
      .readdirSync(dir)
      .filter((n) => n.endsWith('.sql'))
      .sort()) {
      const sql = fs.readFileSync(path.join(dir, name), 'utf8').replace(/\r\n/g, '\n');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const { rows } = await db.query('SELECT checksum FROM schema_history WHERE name=$1', [name]);
      if (rows.length) {
        if (rows[0].checksum !== checksum) throw Error('Changed migration: ' + name);
        continue;
      }
      if (
        name.startsWith('001') &&
        (
          await db.query(
            "SELECT 1 FROM pg_namespace WHERE nspname IN ('user_service','billing_service','platform_service','practice_service','communication_service') AND EXISTS (SELECT FROM pg_class WHERE relnamespace=pg_namespace.oid AND relkind='r')",
          )
        ).rowCount
      )
        throw Error(
          'Existing service tables found. Restore into a fresh staging database and import before switching.',
        );
      await db.query(sql);
      await db.query('INSERT INTO schema_history(name,checksum) VALUES($1,$2)', [name, checksum]);
      console.log('Applied', name);
    }
    for (const role of ['portal_runtime', 'stripe_runtime']) {
      const password = process.env[role.toUpperCase() + '_PASSWORD'];
      if (!password || !/^[a-zA-Z0-9_-]{24,128}$/.test(password))
        throw Error('Set a long URL-safe password for ' + role);
      if (!(await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount)
        await db.query('CREATE ROLE ' + role + " LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '" + password + "'");
      if (
        (await db.query('SELECT 1 FROM pg_roles WHERE rolname=$1 AND (rolsuper OR rolbypassrls)', [role]))
          .rowCount
      )
        throw Error('Privileged runtime role rejected');
      await db.query('GRANT USAGE ON SCHEMA app TO ' + role);
    }
    await db.query(fs.readFileSync(path.join(__dirname, '../infra/grants.sql'), 'utf8'));
    await db.query('COMMIT');
  } finally {
    await db.end();
  }
}
migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
