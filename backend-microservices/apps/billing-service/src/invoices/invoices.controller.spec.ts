import { Test } from '@nestjs/testing';
import { InvoicesController } from './invoices.controller';
import { PrismaService } from '../prisma/prisma.service';
import { StripeStore } from '../payments/stripe-store';

describe('InvoicesController', () => {
  let controller: InvoicesController;
  const createdInvoice = { id: 'inv-1', clientId: 'client-1', amount: 500 };
  const enqueue = jest.fn().mockResolvedValue({});
  const mockPrisma = {
    $transaction: jest.fn(async (cb: any) =>
      cb({
        invoice: { create: jest.fn().mockResolvedValue(createdInvoice) },
        outboxEvent: { create: enqueue },
      }),
    ),
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [InvoicesController],
      providers: [{ provide: PrismaService, useValue: mockPrisma },{provide:StripeStore,useValue:{}}],
    }).compile();
    controller = moduleRef.get(InvoicesController);
  });

  it('returns the collectible balance in cents for both the client list and details', async () => {
    const invoice = { id: 'one', status: 'DUE', currency: 'USD', amount: 125,
      payments: [{status:'SUCCESS',amount:25},{status:'FAILED',amount:15}] };
    const api = new InvoicesController({invoice:{
      findFirst: jest.fn().mockResolvedValue(invoice),
      findMany: jest.fn().mockResolvedValue([invoice,{...invoice,status:'VOID'}]),
    }} as any,{run:jest.fn().mockResolvedValue([])} as any);
    const req = {user:{tenant_id:'tenant-1', id:'client-1', user_type:'client'}};
    expect((await api.findAll(req)).data.map(row => row.remaining_cents)).toEqual([10000,0]);
    expect((await api.findOne(req,'one')).data.remaining_cents).toBe(10000);
  });

  it('creates invoice in transaction and queues INVOICE_CREATED', async () => {
    const res = await controller.create(
      { user: { tenant_id: 'tenant-1' }, headers: {} },
      { client_id: 'client-1', amount: 500 },
    );
    expect(res.success).toBe(true);
    expect(res.data).toEqual({ ...createdInvoice, client_id: createdInvoice.clientId });
    expect(enqueue).toHaveBeenCalledWith({
      data: expect.objectContaining({ eventType: 'invoice.created', tenantId: 'tenant-1' }),
    });
  });
});
