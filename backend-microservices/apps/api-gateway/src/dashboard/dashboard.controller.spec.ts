import { overview } from './overview';
import { Test } from '@nestjs/testing';
import { DashboardController } from './dashboard.controller';
import { CacheService } from '@workspace/cache';

describe('DashboardController', () => {
  let controller: DashboardController;
  const mockCache = {
    get: jest
      .fn()
      .mockResolvedValue({
        mattersCount: 3,
        appointmentsCount: 2,
        tasksCount: 5,
        invoicesCount: 1,
        clientsCount: 4,
      }),
    set: jest.fn(),
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [{ provide: CacheService, useValue: mockCache }],
    }).compile();
    controller = moduleRef.get(DashboardController);
  });

  it('returns cached overview from Redis CacheService', async () => {
    const res = await controller.getOverview({ user: { id: 'u1', tenant_id: 't1' }, headers: {} });
    expect(res.success).toBe(true);
    expect(res.cached).toBe(true);
    expect(res.data.mattersCount).toBe(3);
  });
  it('aggregates paid invoices, upcoming items and staff queues for the selected period', () => {
    const now = new Date('2026-12-17T12:00:00Z');
    const result = overview(
      {
        matters: [{ stage: 'INTAKE', caseType: 'DIVORCE', createdAt: now.toISOString() }],
        appointments: [{ status: 'CONFIRMED', dateTime: '2026-12-17T13:00:00Z', clientId: 'c' }],
        clients: [{ id: 'c', fullName: 'Example' }],
        leads: [{ status: 'NEW' }],
        documents: [{ status: 'PENDING' }],
        tasks: [{ status: 'OPEN', dueDate: '2026-12-18T10:00:00Z' }],
        invoices: [
          { status: 'PAID', amount: '20.50', paidAt: now.toISOString() },
          { status: 'PAID', amount: 100, paidAt: '2026-10-01' },
        ],
      },
      '7d',
      now,
    );
    expect(result.kpis.collectedRevenue.value).toBe(20.5);
    expect(result.upcomingConsultations[0].name).toBe('Example');
    expect(result.stats.todayAppointments).toBe(1);
    expect(result.queue.totalWaiting).toBe(3);
    expect(result.caseload.familyCount).toBe(1);
  });
});
