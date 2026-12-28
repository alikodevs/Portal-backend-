import cron from 'node-cron';
import { Op } from 'sequelize';
import { Tenant, Invoice, Client, PaymentReminder } from '../models/index.js';
import EmailService from './emailService.js';
import NotificationService from './notificationService.js';

const cronState = {
  active: false,
  cronExpression: process.env.INVOICE_CRON_EXPRESSION || '*/15 * * * *',
  timezone: process.env.TZ || undefined,
  lastRunAt: null,
  lastSummary: null,
};

export function getInvoiceCronStatus() {
  return { ...cronState };
}

/**
 * Checks unpaid invoices whose due_date or overdue date has arrived
 * and sends SMTP email notifications once per milestone (`DUE_DATE_EMAIL` / `OVERDUE_EMAIL`).
 */
export async function runDueDateInvoiceCheck({ tenantId = null, force = false } = {}) {
  const tenants = tenantId
    ? await Tenant.findAll({ where: { id: tenantId } })
    : await Tenant.findAll();

  const summary = {
    checkedAt: new Date().toISOString(),
    tenantsChecked: tenants.length,
    dueInvoicesFound: 0,
    overdueMarked: 0,
    sentCount: 0,
    overdueSentCount: 0,
    dueSentCount: 0,
    skippedCount: 0,
    failedCount: 0,
    details: [],
  };

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  for (const tenant of tenants) {
    const smtp = await EmailService.resolveSmtpConfig({ tenant });
    if (!smtp.enabled || !smtp.host) {
      summary.details.push({
        tenantId: tenant.id,
        status: 'skipped',
        reason: 'SMTP not configured or disabled',
      });
      continue;
    }

    if (!force && !smtp.send_invoice_due_notices) {
      summary.details.push({
        tenantId: tenant.id,
        status: 'skipped',
        reason: 'Due-date / overdue invoice notifications disabled in settings',
      });
      continue;
    }

    const cutoffEnd = new Date(now);
    cutoffEnd.setDate(cutoffEnd.getDate() + Number(smtp.invoice_due_days_before || 0));
    cutoffEnd.setHours(23, 59, 59, 999);

    const dueInvoices = await Invoice.findAll({
      where: {
        tenant_id: tenant.id,
        status: { [Op.in]: ['DUE', 'OVERDUE'] },
        due_date: { [Op.ne]: null, [Op.lte]: cutoffEnd },
      },
      include: [{ model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] }],
      order: [['due_date', 'ASC']],
    });

    summary.dueInvoicesFound += dueInvoices.length;

    for (const invoice of dueInvoices) {
      const isPastDue = Boolean(invoice.due_date && new Date(invoice.due_date) < startOfToday);
      const isOverdueNow = invoice.status === 'OVERDUE' || isPastDue;

      // Transition DUE -> OVERDUE when the overdue date has arrived
      if (invoice.status === 'DUE' && isPastDue) {
        await invoice.update({ status: 'OVERDUE' });
        summary.overdueMarked += 1;
      }

      if (!invoice.client_id || !invoice.client?.email) {
        summary.skippedCount += 1;
        summary.details.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number,
          status: 'skipped',
          reason: 'No client email attached',
        });
        continue;
      }

      // Separate milestone tracking so an invoice emailed on its due date ALSO gets notified once overdue
      const milestoneType = isOverdueNow ? 'OVERDUE_EMAIL' : 'DUE_DATE_EMAIL';

      const alreadySent = await PaymentReminder.findOne({
        where: {
          invoice_id: invoice.id,
          reminder_type: milestoneType,
          status: 'SENT',
        },
      });

      if (alreadySent && !force) {
        summary.skippedCount += 1;
        continue;
      }

      const sendResult = await NotificationService.sendInvoiceDueNotification({
        invoice,
        client: invoice.client,
        tenant,
        reminderType: isOverdueNow ? 'OVERDUE' : 'DUE_DATE_EMAIL',
        force,
      });

      if (sendResult.success) {
        await PaymentReminder.create({
          tenant_id: tenant.id,
          client_id: invoice.client_id,
          invoice_id: invoice.id,
          reminder_type: milestoneType,
          scheduled_date: invoice.due_date || new Date(),
          sent_at: new Date(),
          status: 'SENT',
          message_template: `Cron ${milestoneType} (${sendResult.messageId || 'sent'}) -> ${invoice.client.email}`,
        });
        summary.sentCount += 1;
        if (isOverdueNow) {
          summary.overdueSentCount += 1;
        } else {
          summary.dueSentCount += 1;
        }
        summary.details.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number,
          milestone: milestoneType,
          email: invoice.client.email,
          status: 'sent',
          messageId: sendResult.messageId,
        });
      } else if (sendResult.skipped) {
        summary.skippedCount += 1;
        summary.details.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number,
          milestone: milestoneType,
          status: 'skipped',
          reason: sendResult.reason,
        });
      } else {
        summary.failedCount += 1;
        summary.details.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number,
          milestone: milestoneType,
          email: invoice.client.email,
          status: 'failed',
          error: sendResult.error,
        });
      }
    }
  }

  cronState.lastRunAt = summary.checkedAt;
  cronState.lastSummary = {
    dueInvoicesFound: summary.dueInvoicesFound,
    overdueMarked: summary.overdueMarked,
    sentCount: summary.sentCount,
    overdueSentCount: summary.overdueSentCount,
    dueSentCount: summary.dueSentCount,
    skippedCount: summary.skippedCount,
    failedCount: summary.failedCount,
  };

  return summary;
}

/**
 * Starts the due-date & overdue invoice cron job using node-cron.
 */
export function startInvoiceDueScheduler() {
  const rawExpr = (process.env.INVOICE_CRON_EXPRESSION || '*/15 * * * *').trim();
  const expr = cron.validate(rawExpr) ? rawExpr : '*/15 * * * *';
  if (expr !== rawExpr) {
    console.warn(`[InvoiceCron] Invalid INVOICE_CRON_EXPRESSION "${rawExpr}", falling back to "${expr}"`);
  }

  cronState.cronExpression = expr;
  cronState.active = true;

  const runSafely = async (trigger = 'cron') => {
    try {
      const res = await runDueDateInvoiceCheck();
      if (res.sentCount > 0 || res.overdueMarked > 0 || res.failedCount > 0) {
        console.log(
          `[InvoiceCron:${trigger}] Checked ${res.dueInvoicesFound} invoice(s): overdueMarked=${res.overdueMarked}, sent=${res.sentCount} (overdue=${res.overdueSentCount}, due=${res.dueSentCount}), failed=${res.failedCount}`
        );
      }
    } catch (err) {
      console.error(`[InvoiceCron:${trigger}] Error checking due/overdue invoices:`, err.message);
    }
  };

  const initialTimer = setTimeout(() => runSafely('startup'), 5000);
  const cronTask = cron.schedule(
    expr,
    () => runSafely('schedule'),
    cronState.timezone ? { timezone: cronState.timezone } : undefined
  );

  console.log(`[InvoiceCron] Scheduled due/overdue invoice notifications with cron "${expr}"`);

  return () => {
    clearTimeout(initialTimer);
    cronTask.stop();
    cronState.active = false;
  };
}

export default {
  runDueDateInvoiceCheck,
  startInvoiceDueScheduler,
  getInvoiceCronStatus,
};
