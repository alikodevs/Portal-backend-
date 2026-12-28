import { Payment, PaymentPlan, PaymentReminder, Invoice, Client, Appointment } from '../models/index.js';
import NotificationService from '../services/notificationService.js';

// Payments
export const getPayments = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.invoice_id) where.invoice_id = req.query.invoice_id;
    if (req.query.payment_plan_id) where.payment_plan_id = req.query.payment_plan_id;
    if (req.query.status) where.status = req.query.status;

    const payments = await Payment.findAll({
      where,
      include: [
        {
          model: Invoice,
          as: 'invoice',
          attributes: ['id', 'invoice_number', 'amount', 'status', 'client_id'],
          include: [{ model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] }],
        },
        { model: PaymentPlan, as: 'payment_plan' },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: payments.length, data: payments });
  } catch (err) {
    next(err);
  }
};

export const getPaymentById = async (req, res, next) => {
  try {
    const payment = await Payment.findByPk(req.params.id, {
      include: [
        { model: Invoice, as: 'invoice' },
        { model: PaymentPlan, as: 'payment_plan' },
      ],
    });
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }
    res.json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
};

export const createPayment = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    if (payload.amount === undefined && payload.amount_cents !== undefined) {
      payload.amount = (payload.amount_cents / 100).toFixed(2);
    }
    if (!payload.provider && (payload.payment_method || payload.provider_name)) {
      payload.provider = payload.payment_method || payload.provider_name;
    }
    if (!payload.provider_payment_id && (payload.reference_id || payload.charge_id)) {
      payload.provider_payment_id = payload.reference_id || payload.charge_id;
    }

    // Ensure invoice_id is present to satisfy NOT NULL foreign key constraint
    if (!payload.invoice_id) {
      if (payload.appointment_id) {
        const appt = await Appointment.findByPk(payload.appointment_id);
        if (appt && appt.invoice_id) {
          payload.invoice_id = appt.invoice_id;
        }
      }
      if (!payload.invoice_id) {
        // Fallback: associate to existing open invoice or create one for client
        let clientId = payload.client_id;
        if (!clientId) {
          const firstClient = await Client.findOne({ where: { tenant_id: payload.tenant_id } });
          clientId = firstClient ? firstClient.id : null;
        }
        if (clientId) {
          const randDigits = Math.floor(100000 + Math.random() * 900000);
          const fallbackInv = await Invoice.create({
            tenant_id: payload.tenant_id,
            client_id: clientId,
            amount: payload.amount || 150.0,
            status: payload.status === 'SUCCESS' ? 'PAID' : 'DRAFT',
            due_date: new Date(),
            paid_at: payload.status === 'SUCCESS' ? new Date() : null,
            reference_number: `INV-${randDigits}`,
            line_items: [{ description: 'Practice Portal/ Consultation Deposit', amount: payload.amount || 150.0 }],
          });
          payload.invoice_id = fallbackInv.id;
        }
      }
    }

    const payment = await Payment.create(payload);

    // If payment succeeds, update invoice status if fully paid
    if (payment.status === 'SUCCESS' && payment.invoice_id) {
      const invoice = await Invoice.findByPk(payment.invoice_id, {
        include: [{ model: Payment, as: 'payments' }],
      });
      if (invoice) {
        const totalPaid = invoice.payments
          .filter(p => p.status === 'SUCCESS')
          .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
        if (totalPaid >= parseFloat(invoice.amount)) {
          await invoice.update({ status: 'PAID', paid_at: new Date() });
        }
      }
    }

    res.status(201).json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
};

// Payment Plans
export const getPaymentPlans = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.matter_id) where.matter_id = req.query.matter_id;

    const plans = await PaymentPlan.findAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] },
        { model: Invoice, as: 'invoices' },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: plans.length, data: plans });
  } catch (err) {
    next(err);
  }
};

export const createPaymentPlan = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    const plan = await PaymentPlan.create(payload);
    res.status(201).json({ success: true, data: plan });
  } catch (err) {
    next(err);
  }
};

// Payment Reminders
export const getPaymentReminders = async (req, res, next) => {
  try {
    const where = {};
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.invoice_id) where.invoice_id = req.query.invoice_id;

    const reminders = await PaymentReminder.findAll({
      where,
      include: [
        { model: Invoice, as: 'invoice' },
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email', 'phone'] },
      ],
      order: [['created_at', 'DESC'], ['scheduled_date', 'DESC']],
    });
    res.json({ success: true, count: reminders.length, data: reminders });
  } catch (err) {
    next(err);
  }
};

export const createPaymentReminder = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    let emailDelivery = null;
    if (payload.invoice_id) {
      const invoice = await Invoice.findByPk(payload.invoice_id, {
        include: [{ model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] }],
      });
      if (invoice) {
        if (!payload.tenant_id) payload.tenant_id = invoice.tenant_id;
        if (!payload.client_id) payload.client_id = invoice.client_id;
        emailDelivery = await NotificationService.sendInvoiceDueNotification({
          invoice,
          client: invoice.client,
          reminderType: payload.reminder_type || 'DUE_DATE_EMAIL',
          force: true,
        });
        if (emailDelivery.success) {
          payload.status = 'SENT';
          payload.sent_at = new Date();
          payload.message_template =
            payload.message_template || `SMTP reminder (${emailDelivery.messageId || 'sent'}) -> ${invoice.client?.email}`;
        }
      }
    }

    const reminder = await PaymentReminder.create(payload);
    res.status(201).json({ success: true, data: reminder, emailDelivery });
  } catch (err) {
    next(err);
  }
};

export const sendExistingPaymentReminder = async (req, res, next) => {
  try {
    const reminder = await PaymentReminder.findByPk(req.params.id, {
      include: [
        { model: Invoice, as: 'invoice' },
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] },
      ],
    });
    if (!reminder) {
      return res.status(404).json({ success: false, message: 'Reminder not found' });
    }

    let emailDelivery = null;
    if (reminder.invoice) {
      emailDelivery = await NotificationService.sendInvoiceDueNotification({
        invoice: reminder.invoice,
        client: reminder.client,
        reminderType: reminder.reminder_type || 'DUE_DATE_EMAIL',
        force: true,
      });
    }

    await reminder.update({
      status: 'SENT',
      sent_at: new Date(),
    });

    res.json({ success: true, data: reminder, emailDelivery });
  } catch (err) {
    next(err);
  }
};
