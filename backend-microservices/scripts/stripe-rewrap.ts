import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { StripeSecrets } from '../apps/billing-service/src/payments/stripe-secrets';

// Run offline with writers stopped. Inputs, keys and ciphertext never go to stdout.
async function main() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || new URL(url).pathname !== '/serawitlaw_shared') throw new Error();
  const ring = new StripeSecrets();
  const supplied = process.argv.includes('--from-stdin') ? JSON.parse(readFileSync(0, 'utf8')) : {};
  const apply = process.argv.includes('--apply');
  const db = new Client({ connectionString: url });
  await db.connect();
  let count = 0;
  try {
    await db.query('BEGIN');
    await db.query('SET LOCAL row_security=off');
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query(
      'LOCK TABLE app.tenant_stripe_configs, app.stripe_routes, app.stripe_mfa IN SHARE ROW EXCLUSIVE MODE',
    );
    function rewrap(tenant: string, purpose: string, value: string) {
      let secret: string;
      if (value.startsWith('vps1.')) {
        secret = ring.open(tenant, purpose, value);
      } else {
        if (!Object.prototype.hasOwnProperty.call(supplied, value) || typeof supplied[value] !== 'string')
          throw new Error();
        secret = supplied[value];
      }
      count++;
      return ring.seal(tenant, purpose, secret);
    }

    const configs = await db.query(
      "SELECT id,tenant_id,mode,key_ref FROM app.tenant_stripe_configs WHERE status <> 'DISCONNECTED'",
    );
    for (const row of configs.rows) {
      const value = rewrap(row.tenant_id, row.mode + '/api/' + row.id, row.key_ref);
      await db.query('UPDATE app.tenant_stripe_configs SET key_ref=$1 WHERE id=$2', [value, row.id]);
    }
    const routes = await db.query(
      'SELECT token,tenant_id,mode,secret_ref FROM app.stripe_routes WHERE expires_at IS NULL OR expires_at>now()',
    );
    for (const row of routes.rows) {
      const value = rewrap(row.tenant_id, row.mode + '/webhook/' + row.token, row.secret_ref);
      await db.query('UPDATE app.stripe_routes SET secret_ref=$1 WHERE token=$2', [value, row.token]);
    }
    const users = await db.query('SELECT user_id,tenant_id,secret_ref FROM app.stripe_mfa');
    for (const row of users.rows) {
      const value = rewrap(row.tenant_id, 'mfa/' + row.user_id, row.secret_ref);
      await db.query('UPDATE app.stripe_mfa SET secret_ref=$1 WHERE tenant_id=$2 AND user_id=$3', [
        value,
        row.tenant_id,
        row.user_id,
      ]);
    }
    await db.query(apply ? 'COMMIT' : 'ROLLBACK');
    console.log(apply ? 'Re-encrypted' : 'Dry run rolled back. Checked', count, 'billing credentials');
  } finally {
    await db.end();
  }
}
main().catch(() => {
  console.error(
    'Cannot complete re-encryption. Check database permissions, file keys and any missing legacy values.',
  );
  process.exitCode = 1;
});
