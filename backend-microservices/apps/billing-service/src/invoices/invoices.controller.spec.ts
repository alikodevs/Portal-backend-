import { Test } from '@nestjs/testing';
import { InvoicesController } from './invoices.controller';
import { PrismaService } from '../prisma/prisma.service';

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
      providers: [{ provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    controller = moduleRef.get(InvoicesController);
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
