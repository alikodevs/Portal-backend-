import { BookingController } from './booking.controller';
import { AppointmentsController } from '../appointments/appointments.controller';
import { consultationFee } from '../appointments/booking';

const headers = { 'x-tenant-slug': 'firm' };
const payload = {
  kind: 'booking',
  name: 'Ada',
  email: 'ada@example.org',
  dateTime: '2099-04-12T15:00:00Z',
  appointmentType: 'CONSULT' as const,
};
function setup(fee: number) {
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(
      Response.json({ data: { id: 'firm', branding: { consultation_pricing: { default_fee: fee } } } }),
    );
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    lead: {
      create: jest.fn(({ data }) => ({ id: 'lead', ...data })),
      findFirst: jest.fn().mockResolvedValue({ email: payload.email }),
    },
    appointment: {
      findFirst: jest.fn(),
      create: jest.fn(({ data }) => ({ id: 'a1', ...data })),
      update: jest.fn(({ data }) => ({ id: 'a1', ...data })),
    },
    outboxEvent: { create: jest.fn() },
  };
  const prisma: any = { ...tx, $transaction: (fn: any) => fn(tx) };
  return { tx, controller: new BookingController(prisma), appointments: new AppointmentsController(prisma) };
}
afterEach(() => jest.restoreAllMocks());

it('prioritizes practice pricing, including free overrides, then type aliases', () => {
  const branding = {
    consultation_pricing: { by_practice: { family: 0 }, by_type: { INITIAL_CONSULTATION: 80 }, default_fee: 120 },
  };
  expect(consultationFee(branding, 'CONSULT', 'family')).toBe(0);
  expect(consultationFee(branding, 'CONSULT')).toBe(80);
  expect(consultationFee(branding, 'DOC_REVIEW')).toBe(120);
});
it('creates only a lead for a contact request', async () => {
  const { tx, controller } = setup(0);
  await controller.intake(headers, { ...payload, kind: 'contact' });
  expect(tx.lead.create).toHaveBeenCalledTimes(1);
  expect(tx.appointment.create).not.toHaveBeenCalled();
});
it('confirms a free booking and queues one notice with a meeting link', async () => {
  const { tx, controller } = setup(0);
  const res = await controller.intake(headers, payload);
  expect(res.data).toMatchObject({
    appointment: {
      status: 'CONFIRMED',
      reference_number: expect.any(String),
      meeting_link: expect.stringContaining('https://'),
    },
  });
  expect(tx.outboxEvent.create).toHaveBeenCalledTimes(1);
});
it('uses server pricing even if a submitted booking claims payment', async () => {
  const { controller } = setup(45);
  const body = { ...payload, consultationFee: 0, paymentComplete: true };
  const res = await controller.intake(headers, body);
  expect(res.data).toMatchObject({
    appointment: { status: 'REQUESTED', payment_status: 'UNPAID', consultation_fee: 45, meeting_link: null },
  });
});
it('rejects a conflicting time before inserting a lead', async () => {
  const { controller, tx } = setup(0);
  tx.appointment.findFirst.mockResolvedValue({ id: 'other' });
  await expect(controller.intake(headers, payload)).rejects.toThrow('already reserved');
  expect(tx.lead.create).not.toHaveBeenCalled();
});
it('leaves eligible cancellations pending until a Stripe refund succeeds', async () => {
  const { appointments, tx } = setup(0);
  const appt = {
    id: 'a',
    tenantId: 'firm',
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    consultationFee: 30,
    dateTime: new Date(payload.dateTime),
  };
  tx.appointment.findFirst.mockResolvedValueOnce(appt);
  const res = await appointments.cancelPost({ user: { tenant_id: 'firm', role: 'STAFF' } }, 'a');
  expect(res.data).toMatchObject({ payment_status: 'REFUND_PENDING', status: 'CANCELLED' });
});
it('checks a pending refund on retry without writing pending over a completed refund', async () => {
  const { appointments, tx } = setup(0);
  tx.appointment.findFirst.mockResolvedValueOnce({
    id: 'a', tenantId: 'firm', status: 'CANCELLED', paymentStatus: 'REFUND_PENDING',
    invoiceId: 'invoice', paymentId: 'payment', consultationFee: 30,
  });
  const billing = jest.spyOn(appointments as any, 'billing').mockResolvedValue({ status: 'REFUND_PENDING' });
  await appointments.cancelPost({ user: { tenant_id: 'firm', role: 'STAFF' } }, 'a');
  expect(billing).toHaveBeenCalledWith('refund', expect.objectContaining({ paymentId: 'payment' }));
  expect(tx.appointment.update).not.toHaveBeenCalled();
});
it('keeps the current time when proposing and forbids the same party from accepting', async () => {
  const { appointments, tx } = setup(0);
  const req = { user: { id: 'c1', role: 'CLIENT', tenant_id: 'firm' } };
  const original = { id: 'a1', tenantId: 'firm', status: 'CONFIRMED', dateTime: new Date('2099-04-10T12:00:00Z') };
  tx.appointment.findFirst.mockResolvedValueOnce(original);
  await appointments.reschedule(req, 'a1', { proposedDateTime: payload.dateTime });
  const write = tx.appointment.update.mock.calls[0][0].data;
  expect(write).toMatchObject({ status: 'RESCHEDULE_PROPOSED', proposedBy: 'CLIENT' });
  expect(write.dateTime).toBeUndefined();
  tx.appointment.findFirst.mockResolvedValueOnce({ ...original, ...write });
  await expect(appointments.acceptReschedule(req, 'a1')).rejects.toThrow('own proposal');
  tx.appointment.findFirst.mockResolvedValueOnce({ ...original, ...write });
  const res = await appointments.acceptReschedule({ user: { role: 'STAFF', tenant_id: 'firm' } }, 'a1');
  expect(res.data).toMatchObject({
    status: 'CONFIRMED',
    date_time: new Date(payload.dateTime),
    proposed_by: null,
  });
});
