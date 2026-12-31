const { randomBytes, randomUUID } = require('node:crypto');
const { execFileSync, spawn } = require('node:child_process');
const { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { Client } = require('pg');

const secret = () => randomBytes(32).toString('hex');
const docker = (...args) => execFileSync('docker', args, { windowsHide: true, encoding: 'utf8' }).trim();

async function database(cleanup) {
  const dir = mkdtempSync(join(tmpdir(), 'stripe-test-'));
  cleanup.push(() => rmdirSync(dir));
  for (const key of ['STAFF_MFA_KEY_FILE', 'STRIPE_KEY_FILE']) {
    const path = join(dir, key);
    writeFileSync(path, secret(), { mode: 0o600, flag: 'wx' });
    cleanup.push(() => unlinkSync(path));
    process.env[key] = path;
  }
  // No mounts or persistent volumes. Only stop the containers created by this run.
  function start(port, args) {
    const id = docker('run', '--rm', '-d', '-p', '127.0.0.1::' + port, ...args);
    if (!/^[a-f0-9]{64}$/.test(id)) throw Error('Unexpected container identifier');
    cleanup.push(() => docker('stop', '-t', '3', id));
    return Number(docker('port', id, String(port)).split(':').pop());
  }
  const dbName = 'serawitlaw_shared';
  const password = secret();
  process.env.POSTGRES_PASSWORD = password;
  const port = start(5432, [
    '-e',
    'POSTGRES_PASSWORD',
    '-e',
    'POSTGRES_DB=' + dbName,
    '--tmpfs',
    '/var/lib/postgresql/data:rw',
    'postgres:16-alpine',
  ]);
  delete process.env.POSTGRES_PASSWORD;
  const redis = start(6379, ['redis:7-alpine', 'redis-server', '--save', '', '--appendonly', 'no']);
  const url = (user, pass) => 'postgresql://' + user + ':' + pass + '@127.0.0.1:' + port + '/' + dbName;
  const admin = url('postgres', password);
  const runtime = secret(),
    merchant = secret();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    JWT_SECRET: secret(),
    JWT_SECRET_FILE: '',
    STRIPE_WORKER: 'true',
    STRIPE_PLATFORM_TOKEN: '',
    STRIPE_MODE: 'TEST',
    REDIS_HOST: '127.0.0.1',
    REDIS_PORT: String(redis),
    DATABASE_URL_USER: url('portal_runtime', runtime) + '?schema=app',
    DATABASE_URL_BILLING: url('portal_runtime', runtime) + '?schema=app',
    STRIPE_DATABASE_URL: url('stripe_runtime', merchant),
  });
  let db;
  for (let i = 0; i < 40; i++) {
    db = new Client({ connectionString: admin, connectionTimeoutMillis: 1500 });
    try {
      await db.connect();
      break;
    } catch {
      if (i === 39) throw Error('Test PostgreSQL did not start');
      await sleep(500);
    }
  }
  cleanup.push(() => db.end());
  execFileSync(process.execPath, ['scripts/migrate.cjs'], {
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      MIGRATION_DATABASE_URL: admin,
      PORTAL_RUNTIME_PASSWORD: runtime,
      STRIPE_RUNTIME_PASSWORD: merchant,
    },
  });
  await db.query('SET search_path TO app');
  const tenant = randomUUID(),
    other = randomUUID(),
    invoice = randomUUID();
  const login = { email: 'admin@example.invalid', password: secret(), tenant_slug: 'stripe-test' };
  await db.query(
    "INSERT INTO tenants(id,name,subdomain) VALUES($1,'Test','stripe-test'),($2,'Other','other')",
    [tenant, other],
  );
  await db.query(
    "INSERT INTO profiles(id,tenant_id,email,password_hash,role) VALUES($1,$2,$3,$4,'FIRM_ADMIN')",
    [randomUUID(), tenant, login.email, await require('bcryptjs').hash(login.password, 10)],
  );
  await db.query('INSERT INTO invoices(id,tenant_id,amount) VALUES($1,$2,1.00)', [invoice, tenant]);
  return { db, tenant, other, invoice, login };
}

async function tunnel(cleanup, gateway, allowToken) {
  const publicApp = require('express')();
  const probe = '/webhooks/stripe/' + secret();
  let route;
  publicApp.disable('x-powered-by');
  publicApp.use(async (req, res, next) => {
    const match = /^\/webhooks\/stripe\/([a-f0-9]{64}|connect)$/.exec(req.url);
    if (req.method !== 'POST' || !match || !req.is('application/json')) {
      return res.sendStatus(404);
    }
    if (req.url === probe) return res.sendStatus(204);
    if (!req.headers['stripe-signature']) return res.sendStatus(400);
    const size = Number(req.headers['content-length']);
    if (!Number.isSafeInteger(size) || size <= 0 || size > 1048576) return res.sendStatus(413);
    if (req.url !== route) {
      try {
        if (!allowToken || !(await allowToken(match[1]))) return res.sendStatus(404);
      } catch {
        return res.sendStatus(503);
      }
    }
    req.headers = Object.fromEntries(
      ['content-type', 'content-length', 'stripe-signature']
        .filter((k) => req.headers[k])
        .map((k) => [k, req.headers[k]]),
    );
    next();
  });
  const { mountServiceProxies } = require('../apps/api-gateway/src/proxy');
  mountServiceProxies(publicApp, { BILLING_SERVICE_URL: gateway });
  const server = await new Promise((resolve, reject) => {
    const s = publicApp.listen(0, '127.0.0.1', () => resolve(s)).on('error', reject);
  });
  cleanup.push(() => server.close());
  const child = spawn(
    process.env.CLOUDFLARED || 'cloudflared',
    [
      'tunnel',
      '--no-autoupdate',
      '--protocol',
      'http2',
      '--url',
      'http://127.0.0.1:' + server.address().port,
    ],
    { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  cleanup.push(() => child.kill());
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Tunnel startup timeout')), 60000);
    timer.unref();
    child.once('error', reject);
    child.once('exit', () => reject(Error('Tunnel stopped')));
    child.stderr.on('data', (chunk) => {
      const url = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (url) {
        clearTimeout(timer);
        resolve(url[0]);
      }
      if (/ERR /.test(String(chunk))) console.error('Cloudflare tunnel connection error');
    });
  });
  console.log('Verifying temporary webhook hostname', new URL(origin).hostname);
  const post = { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } };
  // A new Quick Tunnel hostname can take longer than a minute to reach the local resolver.
  for (let i = 0; i < 90; i++) {
    if (child.exitCode !== null || child.signalCode) throw Error('Tunnel stopped');
    let failure;
    const r = await fetch(origin + probe, { ...post, signal: AbortSignal.timeout(8000) }).catch((error) => {
      failure = error.cause?.code || error.name;
      return null;
    });
    if (r?.status === 204) {
      const check = await fetch(origin + '/api/payments/stripe/settings', {
        signal: AbortSignal.timeout(8000),redirect:'manual',
      }).catch(() => null);
      if (!check || check.status >= 500) {
        await sleep(1500);
        continue;
      }
      if (check.status !== 404) throw Error('Public scope failed');
      console.log('Public HTTPS probe passed. Admin routes blocked.');
      process.env.STRIPE_WEBHOOK_ORIGIN = origin;
      child.once('exit', () => {
        if (process.env.STRIPE_WEBHOOK_ORIGIN === origin) delete process.env.STRIPE_WEBHOOK_ORIGIN;
      });
      return (token) => {
        route = '/webhooks/stripe/' + token;
      };
    }
    if (i % 4 === 0) console.log('Waiting for tunnel', r?.status || failure);
    await sleep(1500);
  }
  throw Error('Tunnel not reachable');
}

module.exports = { database, tunnel };
