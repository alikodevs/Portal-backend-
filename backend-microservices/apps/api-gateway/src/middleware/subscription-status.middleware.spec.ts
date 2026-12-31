import { createSubscriptionMiddleware } from './subscription-status.middleware';

describe('SubscriptionStatusMiddleware (api-gateway)', () => {
  it('limits first-factor staff tokens to the verification flow', async () => {
    const cache = { get: jest.fn().mockResolvedValue(null) };
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({ user_type: 'staff', tenant_id: 'firm', aal: 'aal1' }) };
    const middleware = createSubscriptionMiddleware(cache as any, jwt as any);
    for (const [method, originalUrl, allowed] of [
      ['GET', '/api/auth/me', true],
      ['POST', '/api/auth/mfa/verify', true],
      ['GET', '/api/dashboard/stats', false],
      ['GET', '/api/documents', false],
    ] as const) {
      const next = jest.fn();
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await middleware({ method, originalUrl, headers: { authorization: 'Bearer challenge' } }, res, next);
      expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0);
      if (!allowed) expect(res.status).toHaveBeenCalledWith(403);
    }
  });
  it('uses the verified tenant instead of caller supplied routing and status', async () => {
    const cache = { get: jest.fn().mockResolvedValue({ status: 'SUSPENDED' }) };
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({ tenant_id: 'verified' }) };
    const req: any = {
      originalUrl: '/api/payments',
      headers: { authorization: 'Bearer token', 'x-tenant-id': 'forged', 'x-subscription-status': 'ACTIVE' },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await createSubscriptionMiddleware(cache as any, jwt as any)(req, res, jest.fn());
    expect(cache.get).toHaveBeenCalledWith('tenant:sub:verified');
    expect(res.status).toHaveBeenCalledWith(403);
  });
  it('blocks suspended tenants with 403', async () => {
    const mockCache = { get: jest.fn().mockResolvedValue({ status: 'SUSPENDED' }) } as any;
    const mockJwt = { decode: jest.fn() } as any;
    const mw = createSubscriptionMiddleware(mockCache, mockJwt);

    const req: any = { originalUrl: '/api/matters', headers: { 'x-tenant-id': 't-1' } };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    await mw(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('allows active tenants and injects x-subscription-status header', async () => {
    const mockCache = { get: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) } as any;
    const mockJwt = { decode: jest.fn() } as any;
    const mw = createSubscriptionMiddleware(mockCache, mockJwt);

    const req: any = { originalUrl: '/api/matters', headers: { 'x-tenant-id': 't-1' } };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();

    await mw(req, res, next);
    expect(req.headers['x-subscription-status']).toBe('ACTIVE');
    expect(next).toHaveBeenCalled();
  });
});
