import express from 'express';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { mountServiceProxies } from '../apps/api-gateway/src/proxy';
import { sandboxPlatformAccess } from './stripe-local-platform';

describe('local Stripe sandbox routing', () => {
  const platform = express();
  const server = platform.listen(0, '127.0.0.1');
  const sandbox = express();

  beforeAll(async () => {
    if (!server.listening) await new Promise((resolve) => server.once('listening', resolve));
    platform.use(express.json(), (req, res) => {
      const { authorization, cookie, 'x-tenant-id': tenant, 'x-tenant-slug': slug } = req.headers;
      res.json({ path: req.path, body: req.body, authorization, cookie, tenant, slug });
    });
    sandbox.use(sandboxPlatformAccess);
    mountServiceProxies(sandbox, {
      PLATFORM_SERVICE_URL: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    });
  });

  afterAll(() => {
    server.close();
  });

  it('forwards a founding request and referral without the Cedar session', async () => {
    const path = '/api/platform/public/leads';
    const body = {
      kind: 'pilot',
      plan: 'founding',
      full_name: 'Test Owner',
      firm_name: 'Test Firm',
      email: 'owner@example.invalid',
      referral_code: 'PARTNER',
      source_path: '/demo',
    };
    const response = await request(sandbox)
      .post(path)
      .set({
        Authorization: 'Bearer sample',
        Cookie: 'sid=sample',
        'x-tenant-id': 'sample',
        'x-tenant-slug': 'cedar-law-demo',
      })
      .send(body)
      .expect(200);
    expect(response.body).toEqual({ path, body });
  });

  it('keeps public site content available', async () => {
    await request(sandbox).get('/api/platform/public/site').expect(200);
  });

  it('blocks unrelated platform routes and incorrect methods', async () => {
    await request(sandbox).get('/api/platform/admin/leads').expect(404);
    await request(sandbox).get('/api/platform/public/leads').expect(404);
    await request(sandbox).post('/api/platform/public/site').expect(404);
    await request(sandbox).post('/api/platform/public/leads/extra').expect(404);
  });
});
