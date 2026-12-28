import { Router } from 'express';
import {
  getAppointments,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  deleteAppointment,
  acceptAppointment,
  checkoutAppointment,
  verifyPayment,
  rescheduleAppointment,
  acceptReschedule,
  cancelAppointment,
  reportNoShow,
  convertToMatter,
  sendMeetingLinkEmail,
} from '../controllers/appointmentController.js';
import { requireAuth, requireStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.route('/')
  .get(getAppointments)
  .post(requireStaff, createAppointment);

router.route('/:id')
  .get(getAppointmentById)
  .put(requireStaff, updateAppointment)
  .delete(requireStaff, deleteAppointment);

// Lifecycle actions
router.post('/:id/send-meeting-email', requireStaff, sendMeetingLinkEmail);
router.patch('/:id/accept', requireStaff, acceptAppointment);
router.post('/:id/checkout', checkoutAppointment);
router.post('/:id/verify-payment', verifyPayment);
router.post('/:id/reschedule', rescheduleAppointment);
router.patch('/:id/reschedule/accept', acceptReschedule);
router.post('/:id/cancel', cancelAppointment);
router.post('/:id/no-show', requireStaff, reportNoShow);
router.post('/:id/convert-to-matter', requireStaff, convertToMatter);

export default router;
