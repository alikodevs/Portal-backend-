import express from 'express';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { mountServiceProxies } from './proxy';

describe('gateway forwarding', () => {
  const upstream = express();
  const server = upstream.listen(0, '127.0.0.1');
  const app = express();

  beforeAll(async () => {
    if (!server.listening) await new Promise((resolve) => server.once('listening', resolve));
    upstream.use(express.raw({ type: '*/*' }), (req, res) => {
      res.json({ path: req.url, body: req.body?.toString(), signature: req.headers['stripe-signature'] });
    });
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    mountServiceProxies(app, {
      USER_SERVICE_URL: url,
      PRACTICE_SERVICE_URL: url,
      COMMUNICATION_SERVICE_URL: url,
      BILLING_SERVICE_URL: url,
      LEGACY_MONOLITH_URL: url,
    });
  });
  afterAll(() => {
    server.close();
  });

  it.each([
    '/api/auth/login',
    '/api/clients',
    '/api/matters?limit=10',
    '/api/invoices/123',
    '/api/messages/threads',
    '/api/platform/admin/auth/me',
  ])('preserves %s', async (path) => {
    const response = await request(app).get(path).expect(200);
    expect(response.body.path).toBe(path);
  });
  it('forwards the original Stripe bytes and header', async () => {
    const body = '{  "id": "evt_1" }\n';
    const path = '/webhooks/stripe/opaque-token';
    const response = await request(app)
      .post(path)
      .type('json')
      .set('stripe-signature', 'sample')
      .send(body)
      .expect(200);
    expect(response.body).toEqual({ path, body, signature: 'sample' });
  });
  it('preserves multipart upload boundaries and contents', async () => {
    const response = await request(app)
      .post('/api/documents/upload')
      .attach('file', Buffer.from('document content'), 'test.txt')
      .expect(200);
    expect(response.body.body).toContain('filename="test.txt"');
    expect(response.body.body).toContain('document content');
  });
});
