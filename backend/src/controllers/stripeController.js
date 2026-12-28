import StripeService from '../services/stripeService.js';
import { Invoice, Client, Tenant } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import { resolveTenantConsultationFee } from '../utils/consultationPricing.js';

/**
 * GET /api/payments/stripe/config
 * Returns public publishable key so frontend can initialize Stripe.js cleanly
 */
export const getStripeConfig = async (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: StripeService.isStripeConfigured(),
      publishableKey: StripeService.getStripePublishableKey(),
    },
  });
};

/**
 * POST /api/payments/stripe/create-payment-intent
 * Creates a real Stripe PaymentIntent for embedded Stripe CardElement checkout (e.g. /book)
 */
export const createStripePaymentIntent = async (req, res, next) => {
  try {
    if (!StripeService.isStripeConfigured()) {
      return res.status(400).json({ success: false, message: 'Stripe is not configured on the server.' });
    }

    const { amount, currency = 'usd', description, email, invoice_id, appointment_id } = req.body || {};
    let resolvedAmount = Number(amount);

    if ((!resolvedAmount || resolvedAmount <= 0) && invoice_id) {
      const inv = await Invoice.findByPk(invoice_id);
      if (inv) resolvedAmount = Number(inv.amount);
    }

    if (!resolvedAmount || resolvedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Valid payment amount is required.' });
    }

    const paymentIntent = await StripeService.createPaymentIntent({
      amount: resolvedAmount,
      currency,
      description: description || 'Practice Portal& Practice Management Portal Payment',
      receiptEmail: email || req.user?.email || undefined,
      metadata: {
        tenant_id: String(req.tenantId || DEFAULT_TENANT_ID),
        ...(invoice_id ? { invoice_id: String(invoice_id) } : {}),
        ...(appointment_id ? { appointment_id: String(appointment_id) } : {}),
      },
    });

    res.status(201).json({
      success: true,
      data: {
        paymentIntentId: paymentIntent.id,
        clientSecret: paymentIntent.client_secret,
        amount: resolvedAmount,
        currency: paymentIntent.currency,
        status: paymentIntent.status,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/payments/stripe/public-booking-session
 * Creates a Hosted Stripe Checkout Session for the public /book flow
 */
export const createPublicBookingSession = async (req, res, next) => {
  try {
    if (!StripeService.isStripeConfigured()) {
      return res.status(400).json({ success: false, message: 'Stripe is not configured on the server.' });
    }

    const bookingData = req.body || {};
    if (!bookingData.name || !bookingData.email || !bookingData.dateTime) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, and consultation date/time are required.',
      });
    }

    const targetTenantId = bookingData.tenant_id || req.tenantId || DEFAULT_TENANT_ID;
    const tenantRecord = await Tenant.findByPk(targetTenantId);
    const configuredFee = resolveTenantConsultationFee(tenantRecord, bookingData.appointmentType);
    const rawFee = bookingData.consultationFee;
    const fee =
      rawFee !== undefined && rawFee !== null && rawFee !== '' && Number.isFinite(Number(rawFee))
        ? Math.max(0, Number(rawFee))
        : configuredFee;

    if (fee <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Free consultations do not require Stripe checkout.',
      });
    }

    const session = await StripeService.createPublicBookingCheckoutSession({
      bookingData,
      fee,
      tenantId: targetTenantId,
      origin: req.headers.origin,
    });

    res.json({
      success: true,
      url: session.url,
      sessionId: session.id,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/payments/stripe/verify-session
 * Retrieves live Stripe Checkout Session status and triggers idempotent fulfillment
 */
export const verifyStripeSession = async (req, res, next) => {
  try {
    const sessionId = req.body?.session_id || req.query?.session_id;
    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'session_id is required' });
    }

    const session = await StripeService.retrieveCheckoutSession(String(sessionId));
    const result = await StripeService.fulfillStripeCheckoutSession(session);

    res.json({
      success: true,
      data: {
        sessionId: session.id,
        paymentStatus: session.payment_status,
        ...result,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/payments/stripe/webhook
 * Official Stripe Webhook receiver (expects express.raw body)
 */
export const handleStripeWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = StripeService.constructWebhookEvent(req.body, sig);
  } catch (err) {
    console.error('[Stripe Webhook Signature Error]', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;
      await StripeService.fulfillStripeCheckoutSession(session);
    }
    res.json({ received: true });
  } catch (err) {
    console.error('[Stripe Webhook Handler Error]', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
};

export default {
  getStripeConfig,
  createStripePaymentIntent,
  createPublicBookingSession,
  verifyStripeSession,
  handleStripeWebhook,
};

