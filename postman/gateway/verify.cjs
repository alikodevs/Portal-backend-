// Offline export checks. Loads controller metadata without starting servers or opening databases.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const project = path.resolve(__dirname, '../../backend-microservices');
process.chdir(project);
const load = require('node:module').createRequire(path.join(project, 'package.json'));
load('reflect-metadata');
load('ts-node/register/transpile-only');
load('tsconfig-paths/register');
const { RequestMethod } = load('@nestjs/common');
const { hasPermission } = load('@workspace/auth');
const collection = require('./SerawitLaw_Gateway.postman_collection.json');
const env = require('./SerawitLaw_Gateway_Local.postman_environment.json');
const vars = new Map(env.values.map((x) => [x.key, x.value]));
assert.equal(vars.size, env.values.length);
assert.equal(vars.get('allowWrites'), 'false');
for (const setting of env.values) if (setting.type === 'secret') assert.equal(setting.value, '');
const normalized = (route) => route.replace(/:\w+|{{\w+}}/g, ':param');
const expected = new Map();
for (const service of [
  'api-gateway',
  'user-service',
  'practice-service',
  'billing-service',
  'communication-service',
]) {
  const { AppModule } = load('./apps/' + service + '/src/app.module');
  for (const cls of Reflect.getMetadata('controllers', AppModule)) {
    for (const method of Object.getOwnPropertyNames(cls.prototype)) {
      const fn = cls.prototype[method];
      const verb = Reflect.getMetadata('method', fn);
      if (verb === undefined) continue;
      const metadata = (key) => Reflect.getMetadata(key, fn) ?? Reflect.getMetadata(key, cls);
      for (const root of [Reflect.getMetadata('path', cls)].flat()) {
        for (const suffix of [Reflect.getMetadata('path', fn)].flat()) {
          const url = [root, suffix].join('/').split('/').filter(Boolean).join('/');
          if (!url.startsWith('api/')) continue;
          expected.set(normalized(RequestMethod[verb] + ' ' + url.slice(4)), {
            public: !!metadata('isPublic'),
            permissions: metadata('permissions') || [],
          });
        }
      }
    }
  }
}
const nestCount = expected.size;
const legacy = fs.readFileSync('../backend/src/routes/platformRoutes.js', 'utf8');
for (const [, mount, method, route] of legacy.matchAll(
  /(router|admin)\.(get|post|patch|put|delete)\('([^']+)'/g,
)) {
  expected.set(normalized(method.toUpperCase() + ' platform' + (mount === 'admin' ? '/admin' : '') + route), {
    platform: true,
  });
}
expected.set('POST platform/webhooks/stripe', { platform: true });
assert.equal(expected.size - nestCount, 70);
const found = new Set();
const compile = (e) => new Function('pm', 'console', e.script.exec.join('\n'));
const prepare = compile(collection.event.find((e) => e.listen === 'prerequest'));
collection.event.forEach(compile);
let count = 0,
  logins = 0;
for (const group of collection.item) {
  const role = group.name.slice(4).replaceAll(' ', '_');
  const seen = new Set();
  for (const folder of group.item) {
    for (const item of folder.item) {
      count++;
      const request = item.request;
      assert(!seen.has(folder.name + '/' + item.name), item.name);
      seen.add(folder.name + '/' + item.name);
      const key = normalized(request.method + ' ' + request.url.raw.replace('{{baseUrl}}/', ''));
      const route = expected.get(key);
      assert(route, 'Unexpected route ' + key);
      found.add(key);
      const auth = request.auth;
      if (route.platform || route.public) assert.equal(auth.type, 'noauth', key);
      else {
        assert.equal(auth.type, 'bearer', key);
        const token = auth.bearer[0].value;
        assert.equal(
          token
            .slice(2, -7)
            .replace(/([A-Z])/g, '_$1')
            .toUpperCase(),
          role,
          key,
        );
        for (const permission of route.permissions) assert(hasPermission({ role }, permission), role + ' ' + key);
      }
      if (key.includes(' platform/admin/') && request.method !== 'GET')
        assert(
          request.header.some((h) => h.key === 'x-pp-admin' && h.value === '1'),
          key,
        );
      for (const [, name] of JSON.stringify(request).matchAll(/{{(\w+)}}/g))
        assert(vars.has(name), 'Missing ' + name);
      if (request.body?.raw?.startsWith('{\n')) JSON.parse(request.body.raw);
      for (const e of item.event || []) compile(e);
      const locals = new Map(),
        saved = new Map();
      const context = {
        request: {
          method: request.method,
          url: request.url.raw,
          headers: { all: () => request.header },
          auth: { type: auth.type, parameters: () => ({ get: () => auth.bearer[0].value }) },
          body: { raw: request.body?.raw, formdata: { each: (f) => request.body?.formdata?.forEach(f) } },
        },
        variables: { get: (k) => locals.get(k) ?? (vars.get(k) || 'test'), set: (k, val) => locals.set(k, val) },
        environment: { set: (k, val) => saved.set(k, val), unset: (k) => saved.delete(k) },
        execution: {
          skipRequest() {
            throw Error('unexpected skip ' + key);
          },
        },
        response: {
          code: 200,
          json: () => ({ user: { role, tenant_id: 'example', id: 'x' }, token: 'test-token' }),
        },
        test: (_, fn) => fn(),
        expect: (value) => ({
          to: {
            equal: (x) => assert.equal(value, x),
            be: {
              a: (t) => {
                assert.equal(typeof value, t);
                assert(value);
                return { and: { not: { empty: false } } };
              },
            },
          },
        }),
      };
      const quiet = { warn() {} };
      if (request.method === 'GET' || key.endsWith('/login')) {
        prepare(context, quiet);
      } else {
        assert.throws(() => prepare(context, quiet), /unexpected skip/, key);
        locals.set('allowWrites', 'true');
        prepare(context, quiet);
      }
      if (auth.type === 'bearer') {
        const tokenKey = auth.bearer[0].value.slice(2, -2);
        locals.set(tokenKey, '');
        assert.throws(() => prepare(context, quiet), /unexpected skip/, key);
      }
      if (key === 'POST auth/login') {
        logins++;
        for (const e of item.event) compile(e)(context);
        const name = JSON.parse(request.body.raw).email.slice(2, -7);
        assert.equal(saved.get(name + 'Token'), 'test-token');
        context.response.json = () => ({ user: { role: 'WRONG' }, token: 'wrong' });
        assert.throws(() => {
          for (const e of item.event) compile(e)(context);
        });
        assert(!saved.has(name + 'Token'));
      }
    }
  }
}
assert.equal(logins, 3);
assert.deepEqual(
  [...expected.keys()].filter((key) => !found.has(key)),
  [],
);
console.log({
  requests: count,
  roleLogins: logins,
  nestRoutes: nestCount,
  platformRoutes: 70,
  uniqueRoutes: found.size,
  missing: 0,
});
