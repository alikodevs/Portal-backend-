import { createSubscriptionMiddleware } from './subscription-status.middleware';

describe('SubscriptionStatusMiddleware (api-gateway)', () => {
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
