import { Invoice, Client, Matter, Payment, PaymentPlan, PaymentReminder, Tenant } from '../models/index.js';
import NotificationService from '../services/notificationService.js';
import { runDueDateInvoiceCheck, getInvoiceCronStatus } from '../services/invoiceSchedulerService.js';
import { isClientUser } from '../middleware/authMiddleware.js';
import { emitNotification } from './notificationController.js';
import StripeService from '../services/stripeService.js';
import { resolvePortalBaseUrl } from '../utils/urlHelper.js';
import { ensureClientMatter } from '../utils/matterHelpers.js';

async function validateMatterBelongsToClient(matterId, clientId) {
  if (!matterId || !clientId) return null;
  const matter = await Matter.findByPk(matterId, { attributes: ['id', 'client_id'] });
  if (matter && matter.client_id && matter.client_id !== clientId) {
    return 'Selected matter does not belong to the selected client.';
  }
  return null;
}

export const getInvoices = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.status) where.status = req.query.status;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (isClientUser(req)) {
      where.client_id = req.user.id;
    }

    const rawInvoices = await Invoice.findAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] },
        { model: Matter, as: 'matter', attributes: ['id', 'title', 'client_id'] },
      ],
      order: [['created_at', 'DESC']],
    });
    const invoices = isClientUser(req)
      ? rawInvoices.filter((inv) => !inv.matter?.client_id || inv.matter.client_id === req.user.id)
      : rawInvoices;
    res.json({ success: true, count: invoices.length, data: invoices });
  } catch (err) {
    next(err);
  }
};

export const getInvoiceById = async (req, res, next) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Matter, as: 'matter' },
        { model: Payment, as: 'payments' },
        { model: PaymentPlan, as: 'payment_plan' },
      ],
    });
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    if (
      isClientUser(req) &&
      (invoice.client_id !== req.user.id || (invoice.matter?.client_id && invoice.matter.client_id !== req.user.id))
    ) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
};

export const createInvoice = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    if (payload.amount === undefined && payload.amount_cents !== undefined) {
      payload.amount = (payload.amount_cents / 100).toFixed(2);
    }

    const mismatch = await validateMatterBelongsToClient(payload.matter_id, payload.client_id);
    if (mismatch) {
      return res.status(400).json({ success: false, message: mismatch });
    }
    if (payload.client_id && !payload.matter_id) {
      payload.matter_id = await ensureClientMatter({
        tenantId: payload.tenant_id,
        clientId: payload.client_id,
        matterId: null,
      });
    }

    const sendDueEmailFlag = payload.send_due_email !== false;
    const sendImmediateRequest = Boolean(payload.send_email);
    delete payload.send_due_email;
    delete payload.send_email;

    const invoice = await Invoice.create(payload);

    // Email client immediately if requested on creation OR if invoice is already due today/past
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const isDueNow =
      invoice.due_date &&
      (invoice.status === 'DUE' || invoice.status === 'OVERDUE') &&
      new Date(invoice.due_date) <= endOfToday;

    if (invoice.client_id && (sendImmediateRequest || (sendDueEmailFlag && isDueNow))) {
      const client = await Client.findByPk(invoice.client_id);
      if (client?.email) {
        const reminderType = isDueNow && !sendImmediateRequest ? 'DUE_DATE_EMAIL' : 'PAYMENT_REQUEST';
        const emailRes = await NotificationService.sendInvoiceDueNotification({
          invoice,
          client,
          reminderType,
          force: sendImmediateRequest,
        });
        if (emailRes.success) {
          await PaymentReminder.create({
            tenant_id: invoice.tenant_id,
            client_id: invoice.client_id,
            invoice_id: invoice.id,
            reminder_type: reminderType,
            scheduled_date: invoice.due_date || new Date(),
            sent_at: new Date(),
            status: 'SENT',
            message_template: `SMTP ${reminderType.toLowerCase()} (${emailRes.messageId || 'sent'}) -> ${client.email}`,
          });
        }
      }
    }

    res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
};

export const sendInvoiceDueNotice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [{ model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] }],
    });
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const reminderType =
      req.body?.reminder_type || (invoice.status === 'OVERDUE' ? 'OVERDUE' : 'DUE_DATE_EMAIL');

    const emailRes = await NotificationService.sendInvoiceDueNotification({
      invoice,
      client: invoice.client,
      reminderType,
      force: true,
    });

    if (emailRes.success && invoice.client_id) {
      await PaymentReminder.create({
        tenant_id: invoice.tenant_id,
        client_id: invoice.client_id,
        invoice_id: invoice.id,
        reminder_type: reminderType,
        scheduled_date: invoice.due_date || new Date(),
        sent_at: new Date(),
        status: 'SENT',
        message_template: `Manual SMTP ${reminderType.toLowerCase()} (${emailRes.messageId || 'sent'}) -> ${invoice.client?.email}`,
      });
    }

    res.json({
      success: Boolean(emailRes.success),
      message: emailRes.success
        ? `Invoice payment email sent to ${invoice.client?.email}`
        : emailRes.reason || emailRes.error || 'Could not send invoice email.',
      data: emailRes,
    });
  } catch (err) {
    next(err);
  }
};

export const requestInvoicePayment = async (req, res, next) => {
  req.body = { ...(req.body || {}), reminder_type: 'PAYMENT_REQUEST' };
  return sendInvoiceDueNotice(req, res, next);
};

export const getInvoiceCronStatusEndpoint = async (_req, res) => {
  res.json({ success: true, data: getInvoiceCronStatus() });
};

export const processDueInvoiceNotifications = async (req, res, next) => {
  try {
    const summary = await runDueDateInvoiceCheck({
      tenantId: req.tenantId || null,
      force: Boolean(req.body?.force),
    });
    res.json({
      success: true,
      message: `Processed ${summary.dueInvoicesFound} due/overdue invoice(s): ${summary.sentCount} sent (${summary.overdueSentCount} overdue, ${summary.dueSentCount} due), ${summary.skippedCount} skipped, ${summary.failedCount} failed.`,
      data: summary,
    });
  } catch (err) {
    next(err);
  }
};

export const updateInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    const nextMatterId = req.body.matter_id !== undefined ? req.body.matter_id : invoice.matter_id;
    const nextClientId = req.body.client_id !== undefined ? req.body.client_id : invoice.client_id;
    const mismatch = await validateMatterBelongsToClient(nextMatterId, nextClientId);
    if (mismatch) {
      return res.status(400).json({ success: false, message: mismatch });
    }
    await invoice.update(req.body);
    res.json({ success: true, data: invoice });
  } catch (err) {
    next(err);
  }
};

export const deleteInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    await invoice.destroy();
    res.json({ success: true, message: 'Invoice deleted successfully' });
  } catch (err) {
    next(err);
  }
};

export const createCheckoutSession = async (req, res, next) => {
  try {
    const invoice_id = req.body.invoice_id || req.params.id;
    const invoice = await Invoice.findByPk(invoice_id, {
      include: [{ model: Client, as: 'client' }],
    });
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    if (isClientUser(req) && invoice.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    if (StripeService.isStripeConfigured() && !req.body?.instant_demo) {
      const session = await StripeService.createInvoiceCheckoutSession({
        invoice,
        client: invoice.client,
        origin: req.headers.origin,
      });
      return res.json({
        success: true,
        mode: 'stripe',
        sessionId: session.id,
        url: session.url,
      });
    }

    // Fallback when Stripe is not configured
    await invoice.update({ status: 'PAID', paid_at: new Date() });
    await Payment.create({
      tenant_id: invoice.tenant_id,
      invoice_id: invoice.id,
      amount: invoice.amount,
      provider: 'stripe',
      provider_payment_id: `ch_checkout_${Date.now()}`,
      status: 'SUCCESS',
      paid_at: new Date(),
    });

    await emitNotification({
      tenant_id: invoice.tenant_id,
      recipient_type: 'STAFF',
      recipient_id: null,
      type: 'payment',
      title: 'Invoice Paid by Client',
      description: `${invoice.invoice_number || invoice.id.slice(0, 8)} ($${Number(invoice.amount).toFixed(2)})`,
      link: '/app/billing',
    });

    const origin = resolvePortalBaseUrl(req);
    res.json({
      success: true,
      url: `${origin}/client/payments?paid=1&invoice=${invoice.id}`,
    });
  } catch (err) {
    next(err);
  }
};

export const getInvoiceReceipt = async (req, res, next) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Matter, as: 'matter' },
        { model: Payment, as: 'payments' },
      ],
    });
    if (!invoice) {
      return res.status(404).send('<h1>Invoice not found</h1>');
    }
    if (isClientUser(req) && invoice.client_id !== req.user.id) {
      return res.status(403).send('<h1>Access denied</h1>');
    }
    const tenant = invoice.tenant_id ? await Tenant.findByPk(invoice.tenant_id) : null;
    const firmName = tenant?.name || 'Practice Portal';
    const invNum = invoice.invoice_number || `INV-${invoice.id.slice(0, 8).toUpperCase()}`;
    const items = Array.isArray(invoice.line_items) ? invoice.line_items : [];
    const rows = items
      .map(
        (i) =>
          `<tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;">${i.description}</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;text-align:right;">$${Number(i.amount || 0).toFixed(2)}</td></tr>`
      )
      .join('');

    const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${invNum} Receipt - ${firmName}</title></head>
<body style="font-family:Arial,sans-serif;max-width:720px;margin:40px auto;padding:24px;color:#111827;">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111827;padding-bottom:16px;margin-bottom:24px;">
    <div>
      <h1 style="margin:0;font-size:20px;">${firmName}</h1>
      <p style="margin:4px 0 0;font-size:12px;color:#6b7280;">${tenant?.address || ''} ${tenant?.phone ? '· ' + tenant.phone : ''}</p>
    </div>
    <div style="text-align:right;">
      <div style="font-size:18px;font-weight:700;">${invoice.status === 'PAID' ? 'PAYMENT RECEIPT' : 'INVOICE STATEMENT'}</div>
      <div style="font-family:monospace;font-size:13px;color:#374151;">${invNum}</div>
    </div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px;font-size:13px;">
    <div><strong>Billed To:</strong><br/>${invoice.client?.full_name || 'Client'}<br/>${invoice.client?.email || ''}</div>
    <div style="text-align:right;">
      <strong>Status:</strong> ${invoice.status}<br/>
      <strong>Due Date:</strong> ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'Due on Receipt'}<br/>
      ${invoice.paid_at ? `<strong>Paid Date:</strong> ${new Date(invoice.paid_at).toLocaleDateString()}` : ''}
    </div>
  </div>
  <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:24px;">
    <thead><tr style="background:#f3f4f6;"><th style="padding:8px;text-align:left;">Description</th><th style="padding:8px;text-align:right;">Amount</th></tr></thead>
    <tbody>${rows || `<tr><td style="padding:8px;">Legal Services</td><td style="padding:8px;text-align:right;">$${Number(invoice.amount).toFixed(2)}</td></tr>`}</tbody>
    <tfoot><tr><td style="padding:12px 8px;font-weight:700;">Total (${invoice.currency || 'USD'})</td><td style="padding:12px 8px;text-align:right;font-weight:700;font-size:16px;">$${Number(invoice.amount).toFixed(2)}</td></tr></tfoot>
  </table>
  <p style="font-size:12px;color:#6b7280;">Use your browser Print dialog (Ctrl+P / Cmd+P) to save as PDF.</p>
  <script>if(window.location.search.includes('print=1')){window.print();}</script>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    next(err);
  }
};

