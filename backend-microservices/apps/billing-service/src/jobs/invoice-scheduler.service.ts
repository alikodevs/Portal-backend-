import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { SchedulerService } from '@workspace/scheduler';
import type { PaymentReminder } from '@prisma/client/billing';
import { bookingKey, callService } from '@workspace/common';
import { PrismaService } from '../prisma/prisma.service';
import { remainingCents } from '../payments/settlement.service';
import { StripeStore } from '../payments/stripe-store';

const QUEUE_NAME = 'billing.invoice-overdue';
type Delivery = { success: boolean; reason?: string; messageId?: string };

@Injectable()
export class InvoiceSchedulerService implements OnModuleInit {
  constructor(
    private readonly scheduler: SchedulerService,
    private readonly prisma: PrismaService,
    private readonly stripe: StripeStore,
  ) {}

  async onModuleInit() {
    if (process.env.ENABLE_BULLMQ_WORKERS === 'false') return;
    this.scheduler.registerWorker(QUEUE_NAME, async () => {
      await this.prisma.eachFirm(id=>this.processDue(id));
    });
    await this.scheduler
      .getQueue(QUEUE_NAME)
      .add('scan-overdue-invoices', {}, { repeat: { pattern: '*/15 * * * *' } });
  }

  schedule(tenantId: string, invoiceId: string, type: string, date: Date, automatic?: false): Promise<PaymentReminder>;
  schedule(tenantId: string, invoiceId: string, type: string, date: Date, automatic: boolean): Promise<PaymentReminder | null>;
  async schedule(tenantId: string, invoiceId: string, type: string, date: Date, automatic = false) {
    if (!tenantId || !invoiceId || !Number.isFinite(date.getTime()))
      throw new BadRequestException('Invoice and date required');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM invoices WHERE id=${invoiceId}::uuid AND tenant_id=${tenantId}::uuid FOR UPDATE`;
      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (!invoice.clientId || !['DUE', 'OVERDUE'].includes(invoice.status)) {
        if (automatic) return null;
        throw new ConflictException('A client and an outstanding invoice are required');
      }
      if (automatic) {
        const existing = await tx.paymentReminder.findFirst({
          where: { invoiceId, tenantId, reminderType: type },
        });
        if (existing) return null;
      }
      return tx.paymentReminder.create({
        data: {
          tenantId,
          invoiceId,
          clientId: invoice.clientId,
          scheduledDate: date,
          reminderType: type,
        },
      });
    });
  }

  async send(tenantId: string, id: string, force = true) {
    const row = await this.prisma.paymentReminder.findFirst({
      where: { id, tenantId },
      include: { invoice: { include: { payments: true } } },
    });
    if (!row) throw new NotFoundException('Reminder not found');
    const { invoice } = row;
    // Recheck at delivery time because a credit can arrive after scheduling.
    const hostedState = invoice.stripeInvoiceId
      ? await this.stripe.run(tenantId, async db => (await db.query(
          `SELECT hosted_state FROM stripe_attempts
           WHERE tenant_id=$1 AND resource=$2 AND hosted_invoice_id=$3`,
          [tenantId, 'invoice/' + invoice.id, invoice.stripeInvoiceId],
        )).rows[0]?.hosted_state)
      : null;
    const claim = await this.prisma.paymentReminder.updateMany({
      where: { id, tenantId, status: { in: force ? ['PENDING', 'FAILED', 'SKIPPED'] : ['PENDING'] } },
      data: { status: 'SENDING' },
    });
    if (!claim.count) return { success: false, reason: 'Reminder already sent or being processed' };
    let delivery: Delivery;
    if (
      !['DUE', 'OVERDUE'].includes(invoice.status) ||
      (invoice.stripeInvoiceId && hostedState !== 'ISSUED') ||
      remainingCents(invoice) <= 0 ||
      invoice.tenantId !== tenantId ||
      invoice.clientId !== row.clientId
    ) {
      delivery = { success: false, reason: 'Invoice no longer payable' };
    } else {
      try {
        delivery = await callService<Delivery>(
          (process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001') + '/internal/notices/invoice',
          {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-service-key': bookingKey() },
            body: JSON.stringify({
              tenantId,
              clientId: row.clientId,
              number: invoice.invoiceNumber || invoice.id,
              balance: invoice.currency + ' ' + (remainingCents(invoice) / 100).toFixed(2),
              dueDate: invoice.dueDate,
              type: row.reminderType,
              force,
            }),
          },
        );
      } catch {
        await this.prisma.paymentReminder.update({ where: { id }, data: { status: 'FAILED' } });
        return { success: false, reason: 'Delivery failed. Review the mail settings before retrying.' };
      }
    }
    await this.prisma.paymentReminder.update({
      where: { id },
      data: {
        status: delivery.success ? 'SENT' : 'SKIPPED',
        sentAt: delivery.success ? new Date() : null,
      },
    });
    return delivery;
  }

  async processDue(tenantId?: string, force = false) {
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const tomorrow = new Date(today.getTime() + 86400000);
    await this.prisma.invoice.updateMany({
      where: { tenantId, status: 'DUE', dueDate: { lt: today } },
      data: { status: 'OVERDUE' },
    });
    for (const status of ['DUE', 'OVERDUE'] as const) {
      const type = status === 'OVERDUE' ? 'OVERDUE_EMAIL' : 'DUE_DATE_EMAIL';
      const invoices = await this.prisma.invoice.findMany({
        where: {
          tenantId,
          status,
          clientId: { not: null },
          dueDate: { lt: tomorrow },
          reminders: { none: { reminderType: type } },
        },
        take: 100,
        orderBy: { dueDate: 'asc' },
      });
      for (const invoice of invoices) await this.schedule(invoice.tenantId, invoice.id, type, now, true);
    }
    const rows = await this.prisma.paymentReminder.findMany({
      where: { tenantId, status: 'PENDING', scheduledDate: { lte: now } },
      orderBy: { scheduledDate: 'asc' },
      take: 100,
    });
    let sent = 0;
    for (const row of rows) {
      const delivery = await this.send(row.tenantId, row.id, force);
      if (delivery.success) sent++;
    }
    return { success: true, processed: rows.length, sent };
  }
}
