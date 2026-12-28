import { Router } from 'express';
import {
  getInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  createCheckoutSession,
  sendInvoiceDueNotice,
  requestInvoicePayment,
  processDueInvoiceNotifications,
  getInvoiceCronStatusEndpoint,
  getInvoiceReceipt,
} from '../controllers/invoiceController.js';
import { requireAuth, requireStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/cron-status', requireStaff, getInvoiceCronStatusEndpoint);
router.post('/process-due-notifications', requireStaff, processDueInvoiceNotifications);
router.post('/checkout', createCheckoutSession);
router.post('/:id/checkout', createCheckoutSession);
router.post('/:id/send-due-notice', requireStaff, sendInvoiceDueNotice);
router.post('/:id/request-payment', requireStaff, requestInvoicePayment);
router.get('/:id/receipt', getInvoiceReceipt);

router.route('/')
  .get(getInvoices)
  .post(requireStaff, createInvoice);

router.route('/:id')
  .get(getInvoiceById)
  .put(requireStaff, updateInvoice)
  .delete(requireStaff, deleteInvoice);

export default router;
