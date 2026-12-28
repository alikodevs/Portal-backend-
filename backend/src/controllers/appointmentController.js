import { Op } from 'sequelize';
import { Appointment, Client, Matter, Lead, Invoice, Payment } from '../models/index.js';
import MeetingService from '../services/meetingService.js';
import NotificationService from '../services/notificationService.js';
import { isClientUser } from '../middleware/authMiddleware.js';
import { emitNotification } from './notificationController.js';
import StripeService from '../services/stripeService.js';

/**
 * Generate unique reference number: CONS-YYYY-NNNNNN
 */
function generateReferenceNumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `CONS-${year}-${rand}`;
}

export const getAppointments = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.status) where.status = req.query.status;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.matter_id) where.matter_id = req.query.matter_id;
    if (req.query.reference_number) where.reference_number = req.query.reference_number;
    if (isClientUser(req)) {
      where.client_id = req.user.id;
    }

    if (req.query.date_from || req.query.date_to) {
      where.date_time = {};
      if (req.query.date_from) {
        where.date_time[Op.gte] = new Date(req.query.date_from);
      }
      if (req.query.date_to) {
        where.date_time[Op.lte] = new Date(req.query.date_to);
      }
    }

    const appointments = await Appointment.findAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email', 'phone'] },
        { model: Matter, as: 'matter', attributes: ['id', 'title', 'case_type', 'stage'] },
        { model: Lead, as: 'lead', attributes: ['id', 'full_name', 'email', 'phone', 'status'] },
        { model: Invoice, as: 'invoice', attributes: ['id', 'invoice_number', 'amount', 'status'] },
        { model: Payment, as: 'payment', attributes: ['id', 'amount', 'status', 'provider'] },
      ],
      order: [['date_time', 'ASC']],
    });
    res.json({ success: true, count: appointments.length, data: appointments });
  } catch (err) {
    next(err);
  }
};

export const getAppointmentById = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Matter, as: 'matter' },
        { model: Lead, as: 'lead' },
        { model: Invoice, as: 'invoice' },
        { model: Payment, as: 'payment' },
      ],
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (isClientUser(req) && appointment.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, data: appointment });
  } catch (err) {
    next(err);
  }
};

export const createAppointment = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    if (!payload.reference_number) {
      payload.reference_number = generateReferenceNumber();
    }

    // Default status to REQUESTED if not specified
    if (!payload.status) {
      payload.status = payload.payment_status === 'PAID' ? 'CONFIRMED' : 'REQUESTED';
    }

    if (!payload.consultation_type) {
      payload.consultation_type = 'VIDEO';
    }

    // Provision Jitsi video room for confirmed/booked VIDEO consultations
    if (
      (payload.status === 'CONFIRMED' || payload.status === 'BOOKED') &&
      payload.consultation_type === 'VIDEO' &&
      !payload.meeting_link
    ) {
      const room = await MeetingService.provisionMeetingRoom({
        referenceNumber: payload.reference_number,
        tenantId: payload.tenant_id,
        type: payload.consultation_type,
      });
      payload.meeting_link = room.meetingLink;
      payload.google_calendar_event_id = room.calendarEventId;
    }

    const appointment = await Appointment.create(payload);

    // Send confirmation / meeting link email via SMTP when meeting_link is ready
    if (appointment.meeting_link || appointment.status === 'CONFIRMED' || appointment.status === 'BOOKED') {
      const fullAppt = await Appointment.findByPk(appointment.id, {
        include: [
          { model: Client, as: 'client' },
          { model: Lead, as: 'lead' },
        ],
      });
      await NotificationService.sendMeetingLinkEmail({
        appointment: fullAppt || appointment,
        client: fullAppt?.client,
        lead: fullAppt?.lead,
      });
    }

    res.status(201).json({ success: true, data: appointment });
  } catch (err) {
    next(err);
  }
};

export const updateAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const previousLink = appointment.meeting_link;
    const updates = { ...req.body };
    const nextStatus = updates.status || appointment.status;
    const nextType = updates.consultation_type || appointment.consultation_type || 'VIDEO';
    const shouldProvision =
      nextType === 'VIDEO' &&
      !appointment.meeting_link &&
      !updates.meeting_link &&
      (nextStatus === 'CONFIRMED' || nextStatus === 'BOOKED' || updates.provision_video_room);

    if (shouldProvision) {
      const room = await MeetingService.provisionMeetingRoom({
        referenceNumber: appointment.reference_number || `CONS-${appointment.id.slice(0, 8)}`,
        tenantId: appointment.tenant_id,
        type: nextType,
      });
      updates.meeting_link = room.meetingLink;
      updates.google_calendar_event_id = room.calendarEventId;
    }
    const forceSendEmail = Boolean(updates.send_meeting_email);
    delete updates.provision_video_room;
    delete updates.send_meeting_email;

    await appointment.update(updates);

    const linkNewlySet = !previousLink && Boolean(appointment.meeting_link);
    if (linkNewlySet || forceSendEmail) {
      await NotificationService.sendMeetingLinkEmail({
        appointment,
        client: appointment.client,
        lead: appointment.lead,
        force: forceSendEmail,
      });
    }

    res.json({ success: true, data: appointment });
  } catch (err) {
    next(err);
  }
};

/**
 * Send or resend consultation meeting link via SMTP email
 * POST /api/appointments/:id/send-meeting-email
 */
export const sendMeetingLinkEmail = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    if (!appointment.meeting_link && (appointment.consultation_type || 'VIDEO') === 'VIDEO') {
      const room = await MeetingService.provisionMeetingRoom({
        referenceNumber: appointment.reference_number || `CONS-${appointment.id.slice(0, 8)}`,
        tenantId: appointment.tenant_id,
        type: 'VIDEO',
      });
      await appointment.update({
        meeting_link: room.meetingLink,
        google_calendar_event_id: room.calendarEventId,
      });
    }

    const result = await NotificationService.sendMeetingLinkEmail({
      appointment,
      client: appointment.client,
      lead: appointment.lead,
      force: true,
    });

    res.json({
      success: Boolean(result.success),
      message: result.success
        ? 'Meeting link sent via email.'
        : result.reason || result.error || 'Could not send meeting link email.',
      data: {
        ...result,
        meeting_link: appointment.meeting_link,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const deleteAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    await appointment.destroy();
    res.json({ success: true, message: 'Appointment deleted successfully' });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 2: Attorney Accepts Appointment Request
 * PATCH /api/appointments/:id/accept
 */
export const acceptAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    await appointment.update({
      status: 'ACCEPTED_PENDING_PAYMENT',
      payment_status: appointment.payment_status || 'UNPAID',
    });

    res.json({
      success: true,
      message: 'Consultation request accepted. Awaiting client checkout.',
      data: appointment,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 3: Client Checkout for Consultation
 * POST /api/appointments/:id/checkout
 */
export const checkoutAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const tenantId = appointment.tenant_id;
    const fee = Math.max(0, Number(appointment.consultation_fee ?? 0) || 0);

    let clientId = appointment.client_id;
    if (!clientId && appointment.lead) {
      let client = await Client.findOne({ where: { email: appointment.lead.email } });
      if (!client) {
        client = await Client.create({
          tenant_id: tenantId,
          full_name: appointment.lead.full_name,
          email: appointment.lead.email,
          phone: appointment.lead.phone,
          lead_id: appointment.lead.id,
        });
      }
      clientId = client.id;
      await appointment.update({ client_id: clientId });
    }

    // Create or retrieve existing invoice
    let invoice = null;
    if (appointment.invoice_id) {
      invoice = await Invoice.findByPk(appointment.invoice_id);
    }

    if (!invoice) {
      const invoiceNum = `INV-${Date.now().toString().slice(-6)}`;
      invoice = await Invoice.create({
        tenant_id: tenantId,
        client_id: clientId || null,
        invoice_number: invoiceNum,
        amount: fee,
        status: 'DUE',
        due_date: new Date(),
        line_items: [
          {
            description: `Initial Legal Consultation (${appointment.reference_number || 'General'})`,
            amount: fee,
          },
        ],
      });

      await appointment.update({ invoice_id: invoice.id });
    }

    const transactionRef = `TX-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    if (StripeService.isStripeConfigured()) {
      const session = await StripeService.createAppointmentCheckoutSession({
        appointment,
        invoice,
        client: appointment.client,
        lead: appointment.lead,
        origin: req.headers.origin,
      });
      return res.json({
        success: true,
        mode: 'stripe',
        appointmentId: appointment.id,
        referenceNumber: appointment.reference_number,
        consultationFee: fee,
        currency: 'USD',
        invoiceId: invoice.id,
        sessionId: session.id,
        transactionReference: transactionRef,
        checkoutUrl: session.url,
        url: session.url,
        status: 'PENDING',
      });
    }

    res.json({
      success: true,
      mode: 'local',
      appointmentId: appointment.id,
      referenceNumber: appointment.reference_number,
      consultationFee: fee,
      currency: 'USD',
      invoiceId: invoice.id,
      transactionReference: transactionRef,
      checkoutUrl: `/checkout?appointmentId=${appointment.id}&invoiceId=${invoice.id}&ref=${transactionRef}`,
      status: 'PENDING',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 4 & 5: Verify Payment & Provision Video Meeting
 * POST /api/appointments/:id/verify-payment
 */
export const verifyPayment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const { provider = 'STRIPE', transactionReference } = req.body;
    const fee = Math.max(0, Number(appointment.consultation_fee ?? 0) || 0);

    // 1. Ensure client exists for invoice linkage
    let clientId = appointment.client_id;
    const targetEmail = appointment.client?.email || appointment.lead?.email;
    if (!clientId && targetEmail) {
      const existingClient = await Client.findOne({ where: { email: targetEmail } });
      if (existingClient) {
        clientId = existingClient.id;
        await appointment.update({ client_id: clientId });
      }
    }
    if (!clientId) {
      const email = targetEmail || `client_${Date.now()}@example.com`;
      const name = appointment.lead?.full_name || appointment.client?.full_name || 'Consultation Client';
      const phone = appointment.lead?.phone || appointment.client?.phone || null;
      let client = await Client.findOne({ where: { email } });
      if (!client) {
        client = await Client.create({
          tenant_id: appointment.tenant_id,
          full_name: name,
          email,
          phone,
        });
      }
      clientId = client.id;
      await appointment.update({ client_id: clientId });
    }

    // 2. Ensure invoice exists and is marked as paid
    let invoice = null;
    if (appointment.invoice_id) {
      invoice = await Invoice.findByPk(appointment.invoice_id);
    }
    if (!invoice) {
      const randDigits = Math.floor(100000 + Math.random() * 900000);
      invoice = await Invoice.create({
        tenant_id: appointment.tenant_id,
        client_id: clientId,
        amount: fee,
        status: 'PAID',
        due_date: new Date(),
        paid_at: new Date(),
        reference_number: `INV-${randDigits}`,
        line_items: [
          {
            description: `Consultation Booking (${appointment.reference_number || 'CONS'})`,
            amount: fee,
          },
        ],
      });
      await appointment.update({ invoice_id: invoice.id });
    } else {
      await invoice.update({ status: 'PAID', paid_at: new Date() });
    }

    // 3. Create payment record with the guaranteed invoice_id
    const payment = await Payment.create({
      tenant_id: appointment.tenant_id,
      invoice_id: invoice.id,
      amount: fee,
      status: 'SUCCESS',
      provider,
      provider_payment_id: transactionReference || `ch_${Date.now()}`,
      paid_at: new Date(),
    });

    // Provision Meeting Room
    const room = await MeetingService.provisionMeetingRoom({
      referenceNumber: appointment.reference_number,
      tenantId: appointment.tenant_id,
      type: appointment.consultation_type || 'VIDEO',
    });

    await appointment.update({
      status: 'CONFIRMED',
      payment_status: 'PAID',
      payment_id: payment.id,
      meeting_link: room.meetingLink,
      google_calendar_event_id: room.calendarEventId,
    });

    // Send notifications
    await NotificationService.notifyBookingConfirmed({
      appointment,
      client: appointment.client,
      lead: appointment.lead,
    });

    res.json({
      success: true,
      message: 'Payment verified and consultation confirmed.',
      data: {
        appointmentId: appointment.id,
        referenceNumber: appointment.reference_number,
        status: appointment.status,
        paymentStatus: appointment.payment_status,
        meetingLink: appointment.meeting_link,
        googleCalendarEventId: appointment.google_calendar_event_id,
        payment,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 7: Reschedule Proposal
 * POST /api/appointments/:id/reschedule
 */
export const rescheduleAppointment = async (req, res, next) => {
  try {
    const { proposedDateTime, reason, proposedBy = 'CLIENT' } = req.body;
    if (!proposedDateTime) {
      return res.status(400).json({ success: false, message: 'proposedDateTime is required' });
    }

    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (isClientUser(req) && appointment.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const effectiveProposedBy = isClientUser(req) ? 'CLIENT' : proposedBy;
    const nextCount = (appointment.reschedule_count || 0) + 1;

    await appointment.update({
      proposed_date_time: new Date(proposedDateTime),
      proposed_by: effectiveProposedBy,
      reschedule_count: nextCount,
      status: 'RESCHEDULE_PROPOSED',
      client_note: reason ? `${appointment.client_note ? appointment.client_note + '\n' : ''}[Reschedule Req]: ${reason}` : appointment.client_note,
    });

    await emitNotification({
      tenant_id: appointment.tenant_id,
      recipient_type: effectiveProposedBy === 'CLIENT' ? 'STAFF' : 'CLIENT',
      recipient_id: effectiveProposedBy === 'CLIENT' ? null : appointment.client_id,
      type: 'appointment',
      title: 'Consultation Reschedule Proposed',
      description: `${appointment.reference_number || 'Consultation'} proposed for ${new Date(proposedDateTime).toLocaleString()}`,
      link: effectiveProposedBy === 'CLIENT' ? '/app/appointments' : '/client/appointments',
    });

    res.json({
      success: true,
      message: 'Reschedule proposed successfully.',
      data: appointment,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 7.5: Accept Reschedule Proposal
 * PATCH /api/appointments/:id/reschedule/accept
 */
export const acceptReschedule = async (req, res, next) => {
  try {
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (isClientUser(req) && appointment.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    if (!appointment.proposed_date_time) {
      return res.status(400).json({ success: false, message: 'No proposed reschedule time exists.' });
    }

    const updates = {
      date_time: appointment.proposed_date_time,
      proposed_date_time: null,
      proposed_by: null,
      status: 'CONFIRMED',
    };

    if ((appointment.consultation_type || 'VIDEO') === 'VIDEO' && !appointment.meeting_link) {
      const room = await MeetingService.provisionMeetingRoom({
        referenceNumber: appointment.reference_number || `CONS-${appointment.id.slice(0, 8)}`,
        tenantId: appointment.tenant_id,
        type: 'VIDEO',
      });
      updates.meeting_link = room.meetingLink;
      updates.google_calendar_event_id = room.calendarEventId;
    }

    await appointment.update(updates);

    await NotificationService.notifyBookingConfirmed({
      appointment,
      client: appointment.client,
      lead: appointment.lead,
    });

    res.json({
      success: true,
      message: 'Rescheduled appointment confirmed.',
      data: appointment,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 8: Cancel Appointment with Refund Policy Check
 * POST /api/appointments/:id/cancel
 */
export const cancelAppointment = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }
    if (isClientUser(req) && appointment.client_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const hoursUntilAppointment = (new Date(appointment.date_time).getTime() - Date.now()) / (1000 * 60 * 60);
    const isEligibleForRefund = appointment.payment_status === 'PAID' && hoursUntilAppointment >= 24;

    await appointment.update({
      status: 'CANCELLED',
      payment_status: isEligibleForRefund ? 'REFUNDED' : appointment.payment_status,
      client_note: reason ? `${appointment.client_note ? appointment.client_note + '\n' : ''}[Cancellation]: ${reason}` : appointment.client_note,
    });

    await emitNotification({
      tenant_id: appointment.tenant_id,
      recipient_type: isClientUser(req) ? 'STAFF' : 'CLIENT',
      recipient_id: isClientUser(req) ? null : appointment.client_id,
      type: 'appointment',
      title: 'Consultation Cancelled',
      description: `${appointment.reference_number || 'Appointment'} was cancelled.`,
      link: isClientUser(req) ? '/app/appointments' : '/client/appointments',
    });

    res.json({
      success: true,
      message: 'Appointment cancelled.',
      data: {
        appointment,
        refundEligible: isEligibleForRefund,
        refundPolicyTier: isEligibleForRefund ? 'FULL_24H_PRIOR' : 'FORFEIT_LESS_THAN_24H',
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 9: Report No-Show Dispute
 * POST /api/appointments/:id/no-show
 */
export const reportNoShow = async (req, res, next) => {
  try {
    const { reason, reportedBy = 'ATTORNEY', faultParty = 'CLIENT' } = req.body;
    const appointment = await Appointment.findByPk(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    await appointment.update({
      status: 'NO_SHOW',
      no_show_reported_by: reportedBy,
      fault_party: faultParty,
      client_note: reason ? `${appointment.client_note ? appointment.client_note + '\n' : ''}[No-Show]: ${reason}` : appointment.client_note,
    });

    res.json({
      success: true,
      message: 'No-show dispute logged.',
      data: appointment,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Step 10: Convert Consultation to Matter & Retainer Agreement
 * POST /api/appointments/:id/convert-to-matter
 */
export const convertToMatter = async (req, res, next) => {
  try {
    const { caseType, title, retainerAmount = 1500.0 } = req.body;
    const appointment = await Appointment.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Lead, as: 'lead' },
      ],
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found' });
    }

    const tenantId = appointment.tenant_id;
    let client = appointment.client;

    // If client does not exist but we have a lead, create Client from Lead
    if (!client && appointment.lead) {
      const lead = appointment.lead;
      client = await Client.create({
        tenant_id: tenantId,
        full_name: lead.full_name,
        email: lead.email,
        phone: lead.phone,
        lead_id: lead.id,
      });

      await lead.update({ status: 'RETAINED' });
    }

    if (!client) {
      return res.status(400).json({ success: false, message: 'Cannot convert: no client or lead attached to appointment.' });
    }

    const matterTitle = title || `${client.full_name} - ${appointment.application_type || caseType || 'Legal Case'}`;

    const matter = await Matter.create({
      tenant_id: tenantId,
      client_id: client.id,
      title: matterTitle,
      case_type: caseType || appointment.application_type || 'GREEN_CARD',
      stage: 'RETAINED',
      fee_model: 'FLAT_FEE',
      total_fee: retainerAmount,
    });

    await appointment.update({
      client_id: client.id,
      matter_id: matter.id,
      status: 'COMPLETED',
    });

    res.status(201).json({
      success: true,
      message: 'Consultation converted to active matter successfully.',
      data: {
        appointment,
        client,
        matter,
      },
    });
  } catch (err) {
    next(err);
  }
};
