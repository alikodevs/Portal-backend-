// Restore legacy snapshots into an empty migrated staging database. Default to rollback.
const { Client } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const quote = (name) => '"' + name.replaceAll('"', '""') + '"';
const columns = async (db, schema, table) =>
  (
    await db.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 AND is_generated='NEVER' ORDER BY ordinal_position",
      [schema, table],
    )
  ).rows.map((r) => r.column_name);

async function copyTable(source, target, schema, service, table) {
  const legacy = table.replace(
    /^(user|practice|billing|communication|platform)_(processed_events|outbox_events)$/,
    '$2',
  );
  const from = quote(schema) + '.' + quote(legacy);
  const to = 'app.' + quote(table);
  const fields = await columns(source, schema, legacy);
  const expected = await columns(target, 'app', table);
  if (!expected.length || fields.length !== expected.length || expected.some((f) => !fields.includes(f)))
    throw Error(
      'Schema mismatch: ' + service + '/' + legacy + '. Align source snapshot with baseline first.',
    );
  const list = expected.map(quote).join(',');
  if ((await target.query('SELECT 1 FROM ' + to + ' LIMIT 1')).rowCount)
    throw Error('Target must be empty: ' + to);
  await source.query(
    'DECLARE snapshot_rows CURSOR FOR SELECT row_to_json(r)::text AS item FROM ' + from + ' r',
  );
  let count = 0;
  while (true) {
    const { rows } = await source.query('FETCH FORWARD 250 FROM snapshot_rows');
    if (!rows.length) break;
    const batch = '[' + rows.map((r) => r.item).join(',') + ']';
    await target.query(
      'INSERT INTO ' +
        to +
        '(' +
        list +
        ') SELECT ' +
        list +
        ' FROM json_populate_recordset(NULL::' +
        to +
        ',$1::json)',
      [batch],
    );
    count += rows.length;
  }
  await source.query('CLOSE snapshot_rows');
  const actual = Number((await target.query('SELECT count(*) n FROM ' + to)).rows[0].n);
  if (actual !== count) throw Error('Count mismatch: ' + table);
  for (const field of ['amount', 'gross_amount', 'commission_amount', 'total_amount'].filter((f) =>
    fields.includes(f),
  )) {
    const sum = 'SELECT coalesce(sum(' + quote(field) + '),0)::text total FROM ';
    if ((await source.query(sum + from)).rows[0].total !== (await target.query(sum + to)).rows[0].total)
      throw Error('Financial total mismatch: ' + table);
  }
  console.log(table, count);
}

async function run() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || new URL(url).pathname !== '/serawitlaw_shared')
    throw Error('Expected staging database serawitlaw_shared');
  const target = new Client({ connectionString: url });
  await target.connect();
  try {
    await target.query('BEGIN');
    await target.query("SELECT pg_advisory_xact_lock(hashtext('serawitlaw:migrations'))");
    await target.query('SET LOCAL row_security=off');
    for (const service of ['user', 'practice', 'communication', 'billing', 'platform']) {
      const variable = 'SOURCE_' + service.toUpperCase() + '_URL';
      const input = process.env[variable];
      if (!input) throw Error('Missing ' + variable);
      const schema = new URL(input).searchParams.get('schema') || 'public';
      const source = new Client({ connectionString: input });
      await source.connect();
      try {
        await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        await source.query('SET LOCAL row_security=off');
        const models = fs.readFileSync(
          path.resolve(__dirname, '../apps/' + service + '-service/prisma/schema.prisma'),
          'utf8',
        );
        for (const [, table] of models.matchAll(/@@map\("([a-z_]+)"\)/g))
          await copyTable(source, target, schema, service, table);
        if (service === 'user' && (await columns(source, schema, 'staff_mfa')).length)
          await copyTable(source, target, schema, service, 'staff_mfa');
        // The local split-database installation keeps payment enrollment in user_db.app.
        if (service === 'user' && schema === 'public' && (await columns(source, 'app', 'stripe_mfa')).length) {
          if ((await source.query('SELECT 1 FROM app.tenant_stripe_configs LIMIT 1')).rowCount)
            throw Error('Reconcile configured Stripe accounts before importing payment enrollment.');
          for (const table of ['stripe_mfa', 'stripe_audit'])
            await copyTable(source, target, 'app', service, table);
        }
      } finally {
        await source.end();
      }
    }
    await target.query(
      "UPDATE app.affiliate_partners SET payout_mode='ADMIN_APPROVAL' WHERE payout_mode='INSTANT_SPLIT'",
    );
    const apply = process.argv.includes('--commit-staging');
    await target.query(apply ? 'COMMIT' : 'ROLLBACK');
    console.log(apply ? 'Staging import committed' : 'Dry run rolled back');
  } finally {
    await target.end();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
