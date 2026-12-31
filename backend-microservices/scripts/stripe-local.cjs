// Local browser sandbox with a separate shared database and a webhook-only Quick Tunnel.
const { execFileSync } = require('node:child_process');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { tunnel } = require('./stripe-e2e-runtime.cjs');
const { parse } = require('dotenv');
const { sandboxKeys, watchConnectFile } = require('./stripe-local-connect');

const loopback = '127.0.0.1';
const origin = (port) => 'http://' + loopback + ':' + port;
const configPath = '.secrets/stripe-local.env';
const cleanup = [];
let closing = false;
async function shutdown(code) {
  if (closing) return;
  closing = true;
  for (const fn of cleanup.reverse()) {
    try {
      await fn();
    } catch {
      code = 1;
    }
  }
  process.exit(code);
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => void shutdown(0));

function configure() {
  const config = parse(readFileSync(configPath));
  const required = [
    'JWT_SECRET',
    'INTERNAL_SERVICE_KEY',
    'CONTROL_PLANE_WEBHOOK_SECRET',
    'LOCAL_MQ_PASSWORD',
    'PORTAL_RUNTIME_PASSWORD',
    'STRIPE_RUNTIME_PASSWORD',
    'LOCAL_DB_PASSWORD',
  ];
  for (const key of required)
    if (!/^[a-f0-9]{64}$/.test(config[key])) throw Error('Missing sandbox secret ' + key);
  for (const file of ['stripe-local.key', 'staff-mfa.key']) {
    if (!existsSync('.secrets/' + file)) throw Error('Missing local key file: ' + file);
  }
  const binary = resolve('node_modules/.cache/cloudflared.exe');
  if (!process.env.CLOUDFLARED && existsSync(binary)) {
    const digest = createHash('sha256').update(readFileSync(binary)).digest('hex');
    if (digest !== '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264')
      throw Error('Unexpected cached tunnel binary');
    process.env.CLOUDFLARED = binary;
  }
  if (!process.argv.includes('--use-running-services')) {
    execFileSync(
      'docker',
      [
        'compose',
        '-p',
        'serawit-stripe-local',
        '--env-file',
        configPath,
        '-f',
        'docker-compose.stripe-local.yml',
        'up',
        '--wait',
        '--wait-timeout',
        '90',
        '--pull',
        'never',
        '-d',
      ],
      { windowsHide: true, stdio: 'inherit' },
    );
  }
  const db = '@127.0.0.1:56458/serawitlaw_shared';
  const app =
    'postgresql://portal_runtime:' + config.PORTAL_RUNTIME_PASSWORD + db + '?schema=app&connection_limit=3';
  Object.assign(process.env, {
    DOTENV_CONFIG_PATH: configPath,
    NODE_ENV: 'development',
    JWT_SECRET: config.JWT_SECRET,
    JWT_SECRET_FILE: '',
    INTERNAL_SERVICE_KEY: config.INTERNAL_SERVICE_KEY,
    CONTROL_PLANE_WEBHOOK_SECRET: config.CONTROL_PLANE_WEBHOOK_SECRET,
    DATABASE_URL_USER: app,
    DATABASE_URL_PRACTICE: app,
    DATABASE_URL_COMMUNICATION: app,
    DATABASE_URL_BILLING: app,
    STRIPE_DATABASE_URL: 'postgresql://stripe_runtime:' + config.STRIPE_RUNTIME_PASSWORD + db,
    STRIPE_MODE: 'TEST',
    STRIPE_TEST_ONLY: 'true',
    STRIPE_WORKER: 'true',
    STRIPE_PLATFORM_TOKEN: '',
    STRIPE_WEBHOOK_ORIGIN: '',
    STRIPE_PLATFORM_WEBHOOK_SECRET: '',
    ...sandboxKeys(config),
    STRIPE_SECRET_KEY: '',
    STRIPE_WEBHOOK_SECRET: '',
    STRIPE_KEY_FILE: resolve('.secrets/stripe-local.key'),
    STAFF_MFA_KEY_FILE: resolve('.secrets/staff-mfa.key'),
    REDIS_HOST: loopback,
    REDIS_PORT: '56459',
    RABBITMQ_URL: 'amqp://stripe_local:' + config.LOCAL_MQ_PASSWORD + '@127.0.0.1:56460',
    USER_SERVICE_URL: origin(15601),
    PRACTICE_SERVICE_URL: origin(15602),
    COMMUNICATION_SERVICE_URL: origin(15603),
    BILLING_SERVICE_URL: origin(15604),
    PLATFORM_SERVICE_URL: origin(3000),
    FRONTEND_URL: origin(8081),
    ENABLE_DEMO_SEED: 'false',
    ENABLE_LICENSE_HEARTBEAT: 'false',
    SMTP_ENABLED: 'false',
    UPLOAD_ROOT: resolve('.secrets/stripe-local-uploads'),
  });
}

async function start() {
  configure();
  const cli = process.argv.includes('--stripe-cli')
    ? require('./stripe-local-listener').localListener()
    : undefined;
  if (cli) cleanup.push(cli.close);
  require('reflect-metadata');
  const { NestFactory } = require('@nestjs/core');
  const { ValidationPipe } = require('@nestjs/common');
  const { GlobalHttpExceptionFilter } = require('@workspace/common');
  const { CacheService } = require('@workspace/cache');
  const { JwtService } = require('@nestjs/jwt');
  const {
    createSubscriptionMiddleware,
  } = require('../apps/api-gateway/src/middleware/subscription-status.middleware');
  const { mountServiceProxies } = require('../apps/api-gateway/src/proxy');
  async function listen(name, port) {
    const { AppModule } = require('../apps/' + name + '/src/app.module');
    const app = await NestFactory.create(AppModule, {
      rawBody: true,
      abortOnError: false,
      logger: ['error', 'warn'],
    });
    cleanup.push(() => app.close());
    if (name === 'api-gateway') {
      const { sandboxPlatformAccess } = require('./stripe-local-platform');
      app.use(sandboxPlatformAccess);
      app.use(createSubscriptionMiddleware(app.get(CacheService), app.get(JwtService)));
      mountServiceProxies(app);
    }
    app.useGlobalFilters(new GlobalHttpExceptionFilter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(port, loopback);
    console.log(name, 'listening on loopback', port);
    return app;
  }
  const users = await listen('user-service', 15601);
  await listen('practice-service', 15602);
  await listen('communication-service', 15603);
  const billing = await listen('billing-service', 15604);
  await listen('api-gateway', 15600);
  const { StripeStore } = require('../apps/billing-service/src/payments/stripe-store');
  const store = billing.get(StripeStore);
  const { PrismaService } = require('../apps/user-service/src/prisma/prisma.service');
  const { sandboxTenants } = require('./stripe-local-tenants');
  const tenants = await users.get(PrismaService).tenant.findMany({
    select: { id: true, subdomain: true, name: true },
  });
  const sandbox = await sandboxTenants(
    tenants,
    parse(readFileSync(configPath)).STRIPE_LOCAL_TENANT_IDS,
    async (id) => Boolean(await store.config(id, 'LIVE')),
  );
  process.env.STRIPE_LOCAL_TENANT_IDS = sandbox.firms.map(firm => firm.id).join(',');
  cleanup.push(watchConnectFile(configPath, process.env, cli?.sync));
  cli?.sync();
  const root = resolve('..');
  const { createServer } = await import(
    pathToFileURL(resolve(root, 'node_modules/vite/dist/node/index.js')).href
  );
  process.env.VITE_API_BASE_URL = '/api';
  process.env.VITE_API_URL = '/api';
  process.env.VITE_API_PROXY_TARGET = origin(15600);
  process.env.VITE_TENANT_SLUG = sandbox.firms[0].subdomain;
  // Only expose the display name and sign-in slug of approved local workspaces.
  const names = new Map(tenants.map(({ id, name }) => [id, name]));
  process.env.VITE_STRIPE_SANDBOX_FIRMS = JSON.stringify(
    sandbox.firms.map(({ id, subdomain }) => ({ slug: subdomain, name: names.get(id) })),
  );
  const vite = await createServer({
    root,
    configFile: resolve(root, 'vite.config.ts'),
    cacheDir: resolve(root, 'node_modules/.vite-stripe-local'),
    server: {
      host: loopback,
      port: 8081,
      strictPort: true,
      open: false,
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/.secrets/**',
          '**/backend-microservices/**',
          '**/backend/**',
          '**/subscription-server/**',
        ],
      },
    },
  });
  cleanup.push(() => vite.close());
  await vite.listen();
  for (const tenant of sandbox.firms)
    console.log('Ready', origin(8081) + '/sign-in?tab=staff&tenant=' + tenant.subdomain);
  if (cli) return;
  // Local sign-in and setup must remain usable during tunnel DNS failures.
  const tunnelCleanup = [];
  const closeTunnel = () => tunnelCleanup.splice(0).reverse().forEach(fn => fn());
  cleanup.push(closeTunnel);
  for (let attempt=1;attempt<=2;attempt++) {
    try {
      await tunnel(tunnelCleanup, origin(15600), async (token) => token === 'connect'
        ? Boolean(process.env.STRIPE_CONNECT_WEBHOOK_SECRET)
        : sandbox.allows(await store.route(token)));
      break;
    } catch (error) {
      closeTunnel();
      if (closing || attempt===2 || error.message==='Public scope failed') {
        console.warn('Webhook tunnel unavailable. Local settings remain accessible. Restart to retry.');
        return;
      }
      console.warn('Webhook probe failed. Retrying once with a new temporary hostname.');
    }
  }
  console.log('Stripe TEST webhook origin', process.env.STRIPE_WEBHOOK_ORIGIN);
  console.log('Connected-account destination',process.env.STRIPE_WEBHOOK_ORIGIN + '/webhooks/stripe/connect');
  for (const tenant of sandbox.firms) {
    const account = await store.config(tenant.id);
    if (account?.connection_type === 'CONNECT')
      console.warn('Update the sandbox connected-account event destination to the new origin + /webhooks/stripe/connect.');
    else if (account?.status === 'ACTIVE')
      console.warn(tenant.subdomain, 'Use Rotate credentials to register this new tunnel address.');
  }
}
start().catch((e) => {
  console.error(
    'Local Stripe startup failed',
    e.code || e.name,
    String(e.message)
      .replace(/(postgresql|amqp):\/\/[^ ]+/g, '[private]')
      .slice(0, 240),
  );
  void shutdown(1);
});
