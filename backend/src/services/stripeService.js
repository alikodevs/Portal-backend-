import Stripe from 'stripe';
import {
  Invoice,
  Payment,
  Appointment,
  Client,
  Lead,
  Tenant,
} from '../models/index.js';
import { CaseType, AppointmentType } from '../models/enums.js';
import MeetingService from './meetingService.js';
import NotificationService from './notificationService.js';
import { emitNotification } from '../controllers/notificationController.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import { resolvePortalBaseUrl } from '../utils/urlHelper.js';

let cachedStripe = null;
let cachedKey = null;

export function getStripeSecretKey() {
  return process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET || '';
}

export function getStripePublishableKey() {
  return process.env.STRIPE_PUBLIC_KEY || process.env.STRIPE_KEY || '';
}

export function getStripeWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET || '';
}

export function isStripeConfigured() {
  const secret = getStripeSecretKey();
  return Boolean(secret && secret.startsWith('sk_'));
}

export function getStripeClient() {
  const secret = getStripeSecretKey();
  if (!secret) {
    throw new Error('Stripe secret key is not configured on the server.');
  }
  if (!cachedStripe || cachedKey !== secret) {
    cachedStripe = new Stripe(secret);
    cachedKey = secret;
  }
  return cachedStripe;
}

const sanitizeCaseType = (val) => {
  if (!val) return 'NOT_SURE';
  const clean = String(val).toUpperCase().replace(/\s+/g, '_').replace(/-/g, '_');
  if (CaseType.includes(clean)) return clean;
  for (const ct of CaseType) {
    if (clean.includes(ct) || ct.includes(clean)) return ct;
  }
  return 'NOT_SURE';
};

const sanitizeAppointmentType = (val) => {
  if (!val) return 'CONSULT';
  const clean = String(val).toUpperCase().replace(/\s+/g, '_').replace(/-/g, '_');
  if (AppointmentType.includes(clean)) return clean;
  for (const at of AppointmentType) {
    if (clean.includes(at) || at.includes(clean)) return at;
  }
  return 'CONSULT';
};

function resolveFrontendOrigin(reqOrigin) {
  if (reqOrigin) return String(reqOrigin).trim().replace(/\/+$/, '');
  return resolvePortalBaseUrl();
}

export async function createInvoiceCheckoutSession({ invoice, client, origin }) {
  const stripe = getStripeClient();
  const baseUrl = resolveFrontendOrigin(origin);
  const currency = String(invoice.currency || 'USD').toLowerCase();
  const invLabel = invoice.invoice_number || `INV-${String(invoice.id).slice(0, 8).toUpperCase()}`;

  const rawItems = Array.isArray(invoice.line_items) && invoice.line_items.length > 0 ? invoice.line_items : null;
  const line_items = rawItems
    ? rawItems
        .filter((i) => Number(i.amount) > 0)
        .map((item) => ({
          price_data: {
            currency,
            product_data: {
              name: String(item.description || `Practice Portal(${invLabel})`).slice(0, 120),
            },
            unit_amount: Math.max(50, Math.round(Number(item.amount) * 100)),
          },
          quantity: 1,
        }))
    : [
        {
          price_data: {
            currency,
            product_data: {
              name: `Practice Portal— ${invLabel}`,
            },
            unit_amount: Math.max(50, Math.round(Number(invoice.amount || 0) * 100)),
          },
          quantity: 1,
        },
      ];

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: client?.email || undefined,
    line_items,
    metadata: {
      kind: 'invoice',
      invoice_id: String(invoice.id),
      tenant_id: String(invoice.tenant_id || DEFAULT_TENANT_ID),
      client_id: invoice.client_id ? String(invoice.client_id) : '',
    },
    success_url: `${baseUrl}/client/payments?paid=1&invoice=${invoice.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/client/payments?canceled=1&invoice=${invoice.id}`,
  });

  return session;
}

export async function createAppointmentCheckoutSession({ appointment, invoice, client, lead, origin }) {
  const stripe = getStripeClient();
  const baseUrl = resolveFrontendOrigin(origin);
  const fee = Number(appointment.consultation_fee ?? invoice?.amount ?? 0);
  const email = client?.email || lead?.email || undefined;

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: email,
    line_items: [
      {
        price_data: {
          currency: 'usd',
          product_data: {
            name: `Legal Consultation (${appointment.reference_number || 'Video Consult'})`,
            description: `${appointment.consultation_type || 'VIDEO'} consultation scheduled viaPractice Portal Practice Management Portal`,
          },
          unit_amount: Math.max(50, Math.round(fee * 100)),
        },
        quantity: 1,
      },
    ],
    metadata: {
      kind: 'appointment',
      appointment_id: String(appointment.id),
      invoice_id: invoice?.id ? String(invoice.id) : '',
      tenant_id: String(appointment.tenant_id || DEFAULT_TENANT_ID),
      client_id: appointment.client_id ? String(appointment.client_id) : '',
    },
    success_url: `${baseUrl}/client/appointments?paid=1&appointment=${appointment.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/client/appointments?canceled=1&appointment=${appointment.id}`,
  });

  return session;
}

export async function createPublicBookingCheckoutSession({ bookingData, fee, tenantId, origin }) {
  const stripe = getStripeClient();
  const baseUrl = resolveFrontendOrigin(origin);
  const effectiveTenantId = tenantId || DEFAULT_TENANT_ID;
  const amountNum = Math.max(50, Math.round(Number(fee ?? 0) * 100));

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: bookingData.email || undefined,
    line_items: [
      {
        price_data: {
          currency: 'usd',
          product_data: {
            name: `Legal Consultation Booking (${bookingData.appointmentType || 'CONSULT'})`,
            description: `${bookingData.consultationType || 'VIDEO'} — ${bookingData.applicationType || 'Consultation'}`,
          },
          unit_amount: amountNum,
        },
        quantity: 1,
      },
    ],
    metadata: {
      kind: 'public_booking',
      tenant_id: String(effectiveTenantId),
      name: String(bookingData.name || '').slice(0, 120),
      email: String(bookingData.email || '').slice(0, 120),
      phone: String(bookingData.phone || '').slice(0, 60),
      appointmentType: String(bookingData.appointmentType || 'CONSULT').slice(0, 50),
      applicationType: String(bookingData.applicationType || 'NOT_SURE').slice(0, 50),
      consultationType: String(bookingData.consultationType || 'VIDEO').slice(0, 30),
      uscisFormCode: String(bookingData.uscisFormCode || '').slice(0, 40),
      dateTime: String(bookingData.dateTime || new Date().toISOString()).slice(0, 64),
      clientNote: String(bookingData.clientNote || '').slice(0, 450),
      fee: String((amountNum / 100).toFixed(2)),
    },
    success_url: `${baseUrl}/book?stripe_paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/book?canceled=1`,
  });

  return session;
}

export async function createPaymentIntent({ amount, currency = 'usd', description, receiptEmail, metadata = {} }) {
  const stripe = getStripeClient();
  const amountCents = Math.max(50, Math.round(Number(amount) * 100));
  return stripe.paymentIntents.create({
    amount: amountCents,
    currency: String(currency).toLowerCase(),
    description: description || 'Practice Portal& Practice Management Portal Payment',
    receipt_email: receiptEmail || undefined,
    automatic_payment_methods: { enabled: true },
    metadata,
  });
}

export async function retrieveCheckoutSession(sessionId) {
  const stripe = getStripeClient();
  return stripe.checkout.sessions.retrieve(sessionId);
}

export async function retrievePaymentIntent(paymentIntentId) {
  const stripe = getStripeClient();
  return stripe.paymentIntents.retrieve(paymentIntentId);
}

export function constructWebhookEvent(rawBody, signature) {
  const stripe = getStripeClient();
  const secret = getStripeWebhookSecret();
  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET is not configured');
  }
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}

/**
 * Idempotent fulfillment for completed Stripe Checkout Sessions
 */
export async function fulfillStripeCheckoutSession(session) {
  if (!session) throw new Error('Stripe session missing');
  const paid = session.payment_status === 'paid' || session.status === 'complete';
  if (!paid) {
    return { paid: false, status: session.payment_status || session.status };
  }

  const meta = session.metadata || {};
  const kind = meta.kind || 'invoice';
  const providerPaymentId = String(session.payment_intent || session.id);

  // Check if already recorded idempotently
  const existingPayment = await Payment.findOne({
    where: { provider_payment_id: providerPaymentId },
  });

  if (kind === 'invoice' && meta.invoice_id) {
    const invoice = await Invoice.findByPk(meta.invoice_id, {
      include: [{ model: Client, as: 'client' }],
    });
    if (!invoice) return { paid: true, kind, missing: 'invoice' };

    let payment = existingPayment;
    if (!payment) {
      await invoice.update({ status: 'PAID', paid_at: invoice.paid_at || new Date() });
      payment = await Payment.create({
        tenant_id: invoice.tenant_id,
        invoice_id: invoice.id,
        amount: invoice.amount,
        provider: 'stripe',
        provider_payment_id: providerPaymentId,
        status: 'SUCCESS',
        paid_at: new Date(),
      });

      await emitNotification({
        tenant_id: invoice.tenant_id,
        recipient_type: 'STAFF',
        recipient_id: null,
        type: 'payment',
        title: 'Stripe Invoice Payment Received',
        description: `${invoice.invoice_number || invoice.id.slice(0, 8)} ($${Number(invoice.amount).toFixed(2)})`,
        link: '/app/billing',
      });
    } else if (invoice.status !== 'PAID') {
      await invoice.update({ status: 'PAID', paid_at: invoice.paid_at || new Date() });
    }

    return { paid: true, kind, invoice, payment };
  }

  if (kind === 'appointment' && meta.appointment_id) {
    const appointment = await Appointment.findByPk(meta.appointment_id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });
    if (!appointment) return { paid: true, kind, missing: 'appointment' };

    let resolvedClientId = appointment.client_id;
    let resolvedClient = appointment.client;
    if (!resolvedClientId && appointment.lead) {
      resolvedClient = await Client.findOne({
        where: { tenant_id: appointment.tenant_id, email: appointment.lead.email },
      });
      if (!resolvedClient) {
        resolvedClient = await Client.create({
          tenant_id: appointment.tenant_id,
          full_name: appointment.lead.full_name,
          email: appointment.lead.email,
          phone: appointment.lead.phone || null,
          lead_id: appointment.lead.id,
        });
      }
      resolvedClientId = resolvedClient.id;
    }

    let invoice = null;
    if (appointment.invoice_id || meta.invoice_id) {
      invoice = await Invoice.findByPk(appointment.invoice_id || meta.invoice_id);
    }
    if (!invoice && resolvedClientId) {
      invoice = await Invoice.create({
        tenant_id: appointment.tenant_id,
        client_id: resolvedClientId,
        invoice_number: `INV-${Date.now().toString().slice(-6)}`,
        amount: Number(appointment.consultation_fee ?? 0),
        status: 'PAID',
        due_date: new Date(),
        paid_at: new Date(),
        line_items: [
          {
            description: `Legal Consultation (${appointment.reference_number || 'Video'})`,
            amount: Number(appointment.consultation_fee ?? 0),
          },
        ],
      });
    } else if (invoice && invoice.status !== 'PAID') {
      await invoice.update({ status: 'PAID', paid_at: new Date() });
    }

    let payment = existingPayment;
    if (!payment) {
      payment = await Payment.create({
        tenant_id: appointment.tenant_id,
        invoice_id: invoice.id,
        amount: invoice.amount,
        provider: 'stripe',
        provider_payment_id: providerPaymentId,
        status: 'SUCCESS',
        paid_at: new Date(),
      });
    }

    let meetingLink = appointment.meeting_link;
    let calendarEventId = appointment.google_calendar_event_id;
    const wasAlreadyConfirmed = appointment.status === 'CONFIRMED' && Boolean(meetingLink);

    if (!meetingLink && (appointment.consultation_type || 'VIDEO') === 'VIDEO') {
      const room = await MeetingService.provisionMeetingRoom({
        referenceNumber: appointment.reference_number,
        tenantId: appointment.tenant_id,
        type: 'VIDEO',
      });
      meetingLink = room.meetingLink;
      calendarEventId = room.calendarEventId;
    }

    await appointment.update({
      client_id: resolvedClientId || appointment.client_id,
      invoice_id: invoice?.id || appointment.invoice_id,
      payment_id: payment?.id || appointment.payment_id,
      payment_status: 'PAID',
      status: 'CONFIRMED',
      meeting_link: meetingLink,
      google_calendar_event_id: calendarEventId,
    });

    if (!wasAlreadyConfirmed) {
      await NotificationService.notifyBookingConfirmed({
        appointment,
        client: appointment.client,
        lead: appointment.lead,
      });
      await emitNotification({
        tenant_id: appointment.tenant_id,
        recipient_type: 'STAFF',
        recipient_id: null,
        type: 'payment',
        title: 'Consultation Paid via Stripe',
        description: `${appointment.reference_number || 'Consultation'} is confirmed.`,
        link: '/app/appointments',
      });
    }

    return { paid: true, kind, appointment, invoice, payment };
  }

  if (kind === 'public_booking') {
    if (existingPayment) {
      const existingAppt = await Appointment.findOne({ where: { payment_id: existingPayment.id } });
      return {
        paid: true,
        kind,
        appointment: existingAppt,
        payment: existingPayment,
        emailNotification: { success: true, sent: true },
      };
    }

    const tenantId = meta.tenant_id || DEFAULT_TENANT_ID;
    const email = String(meta.email || session.customer_details?.email || '').trim();
    const name = String(meta.name || session.customer_details?.name || 'Website Visitor').trim();
    const fee = Number(meta.fee ?? (session.amount_total ? session.amount_total / 100 : 0));

    let existingClient = email
      ? await Client.findOne({ where: { tenant_id: tenantId, email } })
      : null;

    const lead = await Lead.create({
      tenant_id: tenantId,
      full_name: name,
      email,
      phone: meta.phone || null,
      case_type: sanitizeCaseType(meta.applicationType),
      source: 'website_booking_stripe',
      status: 'CONSULT_SCHEDULED',
      notes: meta.clientNote || null,
    });

    if (!existingClient) {
      existingClient = await Client.create({
        tenant_id: tenantId,
        full_name: name,
        email: email || `stripe-${Date.now()}@client.local`,
        phone: meta.phone || null,
        lead_id: lead.id,
      });
    }

    const referenceNumber = `CONS-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const consultationType = meta.consultationType || 'VIDEO';
    let meetingLink = null;
    let calendarEventId = null;

    if (consultationType === 'VIDEO') {
      const room = await MeetingService.provisionMeetingRoom({
        referenceNumber,
        tenantId,
        type: consultationType,
      });
      meetingLink = room.meetingLink;
      calendarEventId = room.calendarEventId;
    }

    const invoice = await Invoice.create({
      tenant_id: tenantId,
      client_id: existingClient.id,
      invoice_number: `INV-${Date.now().toString().slice(-6)}`,
      amount: fee,
      status: 'PAID',
      due_date: new Date(),
      paid_at: new Date(),
      line_items: [{ description: `Consultation Booking (${referenceNumber})`, amount: fee }],
    });

    const payment = await Payment.create({
      tenant_id: tenantId,
      invoice_id: invoice.id,
      amount: fee,
      provider: 'stripe',
      provider_payment_id: providerPaymentId,
      status: 'SUCCESS',
      paid_at: new Date(),
    });

    const appointment = await Appointment.create({
      tenant_id: tenantId,
      client_id: existingClient?.id || null,
      lead_id: lead.id,
      invoice_id: invoice.id,
      payment_id: payment.id,
      reference_number: referenceNumber,
      appointment_type: sanitizeAppointmentType(meta.appointmentType),
      application_type: sanitizeCaseType(meta.applicationType),
      consultation_type: consultationType,
      consultation_fee: fee,
      payment_status: 'PAID',
      meeting_link: meetingLink,
      google_calendar_event_id: calendarEventId,
      uscis_form_code: meta.uscisFormCode || null,
      date_time: meta.dateTime ? new Date(meta.dateTime) : new Date(Date.now() + 86400000),
      client_note: meta.clientNote || null,
      status: 'CONFIRMED',
    });

    const emailNotification = await NotificationService.notifyBookingConfirmed({
      appointment,
      client: existingClient,
      lead,
    });

    await emitNotification({
      tenant_id: tenantId,
      recipient_type: 'STAFF',
      recipient_id: null,
      type: 'appointment',
      title: 'New Paid Consultation (Stripe)',
      description: `${name} booked ${consultationType} consultation (${referenceNumber})`,
      link: '/app/appointments',
    });

    return { paid: true, kind, appointment, lead, invoice, payment, emailNotification };
  }

  return { paid: true, kind };
}

export default {
  isStripeConfigured,
  getStripePublishableKey,
  getStripeClient,
  createInvoiceCheckoutSession,
  createAppointmentCheckoutSession,
  createPublicBookingCheckoutSession,
  createPaymentIntent,
  retrieveCheckoutSession,
  retrievePaymentIntent,
  constructWebhookEvent,
  fulfillStripeCheckoutSession,
};

