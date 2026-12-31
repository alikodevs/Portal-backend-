// Compare the explicit non-platform Express routes with registered Nest controllers.
// This checks declarations only. Gateway forwarding and payloads need separate tests.
require('reflect-metadata');
const { Test } = require('@nestjs/testing');
const { RequestMethod } = require('@nestjs/common');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

const array = (value) => (Array.isArray(value) ? value : [value]);
const route = (...segments) => '/' + segments.join('/').split('/').filter(Boolean).join('/');
const source = (name) => readFileSync(resolve(__dirname, '../../backend/src', name + '.js'), 'utf8');

function expressRoutes() {
  const index = source('routes/index');
  const routes = new Set();
  for (const [, verb, url] of source('app').matchAll(/app\.(get|post|put|patch|delete)\(\s*'(\/api\/[^']+)'/g)) {
    if (!url.startsWith('/api/platform/')) routes.add(verb.toUpperCase() + ' ' + url);
  }
  for (const [, verb, url] of index.matchAll(/apiRouter\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
    routes.add(verb.toUpperCase() + ' ' + route('api', url));
  }
  for (const [, prefix, name] of index.matchAll(/apiRouter.use\('([^']+)', (\w+)\)/g)) {
    let parent;
    for (const [, verb, url] of source('routes/' + name).matchAll(
      /\.(route|get|post|put|patch|delete)\(\s*(?:'([^']+)')?/g,
    )) {
      if (verb === 'route') parent = url;
      else routes.add(verb.toUpperCase() + ' ' + route('api', prefix, url ?? parent));
    }
  }
  if (routes.size < 144) throw Error('Legacy route inventory shrank. Check Express mounts and parser.');
  return routes;
}

async function check() {
  const legacy = expressRoutes();
  const endpoints = new Set();
  for (const name of [
    'api-gateway',
    'user-service',
    'billing-service',
    'communication-service',
    'practice-service',
  ]) {
    const { AppModule } = require('../apps/' + name + '/src/app.module');
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    try {
      for (const controller of Reflect.getMetadata('controllers', AppModule)) {
        for (const key of Object.getOwnPropertyNames(controller.prototype)) {
          const handler = controller.prototype[key];
          if (typeof handler !== 'function') continue;
          const method = Reflect.getMetadata('method', handler);
          if (method === undefined) continue;
          for (const prefix of array(Reflect.getMetadata('path', controller))) {
            for (const segment of array(Reflect.getMetadata('path', handler))) {
              endpoints.add(RequestMethod[method] + ' ' + route(prefix, segment));
            }
          }
        }
      }
    } finally {
      await mod.close();
    }
  }
  // The shared ingress authenticates the tenant by its endpoint-specific signing secret.
  if (!endpoints.has('POST /webhooks/stripe/:token')) throw Error('Missing Stripe ingress');
  legacy.delete('POST /api/payments/stripe/webhook');
  // Clients read the appointment after checkout. Only the verified worker may settle it.
  const browserVerification = 'POST /api/appointments/:id/verify-payment';
  if (endpoints.has(browserVerification)) throw Error('Browser payment verification must stay retired');
  legacy.delete(browserVerification);
  legacy.add('GET /api/appointments/:id');
  legacy.add('POST /internal/bookings/settle');
  const missing = [...legacy].filter((entry) => !endpoints.has(entry));
  console.log({ legacy: legacy.size, missing });
  if (missing.length) process.exitCode = 1;
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
