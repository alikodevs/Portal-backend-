import { Router } from 'express';
import {
  getPayments,
  getPaymentById,
  createPayment,
  getPaymentPlans,
  createPaymentPlan,
  getPaymentReminders,
  createPaymentReminder,
  sendExistingPaymentReminder,
} from '../controllers/paymentController.js';
import { processDueInvoiceNotifications } from '../controllers/invoiceController.js';
import {
  getStripeConfig,
  createStripePaymentIntent,
  createPublicBookingSession,
  verifyStripeSession,
} from '../controllers/stripeController.js';

const router = Router();

// Stripe gateway endpoints (mounted above /:id)
router.get('/stripe/config', getStripeConfig);
router.post('/stripe/create-payment-intent', createStripePaymentIntent);
router.post('/stripe/public-booking-session', createPublicBookingSession);
router.post('/stripe/verify-session', verifyStripeSession);

// Payment endpoints
router.route('/').get(getPayments).post(createPayment);
router.route('/plans').get(getPaymentPlans).post(createPaymentPlan);
router.route('/reminders').get(getPaymentReminders).post(createPaymentReminder);
router.post('/reminders/process-due', processDueInvoiceNotifications);
router.patch('/reminders/:id/send', sendExistingPaymentReminder);
router.route('/:id').get(getPaymentById);

export default router;
