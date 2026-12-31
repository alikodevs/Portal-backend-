import { reconcile } from './stripe-reconciliation';
it('checks older local obligations without importing unrelated merchant activity or posting payments', async () => {
  const retrieve = jest
    .fn()
    .mockResolvedValue({
      payment_status: 'paid',
      metadata: { attemptId: 'one' },
      amount_total: 10000,
      currency: 'usd',
    });
  const query = jest
    .fn()
    .mockResolvedValueOnce({
      rows: [{ id: 'one', session_id: 'cs_late', currency: 'usd', amount_minor: '10000', overdue: true }],
    });
  const store = {
    client: async () => ({ config: { id: 'firm' }, stripe: { checkout: { sessions: { retrieve } } } }),
    run: async (_tenant: string, fn: any) => fn({ query }),
  };
  await expect(reconcile(store as any, 'tenant', 'TEST')).resolves.toEqual({ discrepancies: ['cs_late'] });
  expect(retrieve).toHaveBeenCalledWith('cs_late');
  expect(query.mock.calls[0][0]).not.toContain('created_at >');
  expect(query.mock.calls[1][0]).toContain('INSERT INTO reconciliation_runs');
  expect(query).toHaveBeenCalledTimes(2);
});
