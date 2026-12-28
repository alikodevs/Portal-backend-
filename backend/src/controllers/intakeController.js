import { IntakeResponse, InjuryCaseDetail, Matter, Client, Lead, Appointment, Invoice, Payment, Tenant } from '../models/index.js';
import { CaseType, AppointmentType } from '../models/enums.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import { resolveTenantConsultationFee } from '../utils/consultationPricing.js';
import MeetingService from '../services/meetingService.js';
import NotificationService from '../services/notificationService.js';
import StripeService from '../services/stripeService.js';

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

// Public Intake (Contact form & Website booking)
export const submitPublicIntake = async (req, res, next) => {
  try {
    const {
      kind,
      name,
      email,
      phone,
      caseType,
      message,
      appointmentType,
      applicationType,
      uscisFormCode,
      dateTime,
      clientNote,
    } = req.body;

    const tenant_id = req.body.tenant_id || req.tenantId || DEFAULT_TENANT_ID;

    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required.' });
    }

    if (kind === 'contact') {
      const lead = await Lead.create({
        tenant_id,
        full_name: name.trim(),
        email: email.trim(),
        phone: phone ? phone.trim() : null,
        case_type: sanitizeCaseType(caseType),
        source: 'contact_form',
        status: 'NEW',
        notes: message || null,
      });

      return res.status(201).json({
        success: true,
        ok: true,
        data: { lead },
      });
    }

    if (kind === 'booking') {
      if (!dateTime) {
        return res.status(400).json({ success: false, message: 'dateTime is required for booking.' });
      }

      const year = new Date().getFullYear();
      const rand = Math.floor(100000 + Math.random() * 900000);
      const referenceNumber = `CONS-${year}-${rand}`;
      const tenantRecord = await Tenant.findByPk(tenant_id);
      const configuredFee = resolveTenantConsultationFee(tenantRecord, appointmentType);
      const rawFee = req.body.consultationFee;
      const fee =
        rawFee !== undefined && rawFee !== null && rawFee !== '' && Number.isFinite(Number(rawFee))
          ? Math.max(0, Number(rawFee))
          : configuredFee;
      const paymentIntentId = req.body.paymentIntentId || req.body.stripePaymentIntentId || null;

      let verifiedStripePaid = false;
      if (fee > 0 && paymentIntentId && StripeService.isStripeConfigured()) {
        const pi = await StripeService.retrievePaymentIntent(String(paymentIntentId));
        verifiedStripePaid = pi?.status === 'succeeded';
      }

      const isPaid = fee === 0 || Boolean(req.body.paymentComplete || verifiedStripePaid);
      const status = isPaid ? 'CONFIRMED' : 'REQUESTED';
      const consultationType = req.body.consultationType || 'VIDEO';

      let meetingLink = null;
      let calendarEventId = null;

      if (isPaid && consultationType === 'VIDEO') {
        const room = await MeetingService.provisionMeetingRoom({
          referenceNumber,
          tenantId: tenant_id,
          type: consultationType,
        });
        meetingLink = room.meetingLink;
        calendarEventId = room.calendarEventId;
      }

      let existingClient = await Client.findOne({
        where: { tenant_id, email: email.trim() },
      });

      const lead = await Lead.create({
        tenant_id,
        full_name: name.trim(),
        email: email.trim(),
        phone: phone ? phone.trim() : null,
        case_type: sanitizeCaseType(applicationType),
        source: 'website_booking',
        status: 'CONSULT_SCHEDULED',
        notes: clientNote || null,
      });

      let invoiceId = null;
      let paymentId = null;
      if (isPaid && paymentIntentId) {
        if (!existingClient) {
          existingClient = await Client.create({
            tenant_id,
            full_name: name.trim(),
            email: email.trim(),
            phone: phone ? phone.trim() : null,
            lead_id: lead.id,
          });
        }
        const inv = await Invoice.create({
          tenant_id,
          client_id: existingClient.id,
          invoice_number: `INV-${Date.now().toString().slice(-6)}`,
          amount: fee,
          status: 'PAID',
          due_date: new Date(),
          paid_at: new Date(),
          line_items: [{ description: `Consultation Booking (${referenceNumber})`, amount: fee }],
        });
        invoiceId = inv.id;
        const pay = await Payment.create({
          tenant_id,
          invoice_id: inv.id,
          amount: fee,
          provider: 'stripe',
          provider_payment_id: String(paymentIntentId),
          status: 'SUCCESS',
          paid_at: new Date(),
        });
        paymentId = pay.id;
      }

      const appointment = await Appointment.create({
        tenant_id,
        client_id: existingClient?.id || null,
        lead_id: lead.id,
        invoice_id: invoiceId,
        payment_id: paymentId,
        reference_number: referenceNumber,
        appointment_type: sanitizeAppointmentType(appointmentType),
        application_type: sanitizeCaseType(applicationType),
        consultation_type: consultationType,
        consultation_fee: fee,
        payment_status: isPaid ? 'PAID' : 'UNPAID',
        meeting_link: meetingLink,
        google_calendar_event_id: calendarEventId,
        uscis_form_code: uscisFormCode || null,
        date_time: new Date(dateTime),
        client_note: clientNote || null,
        status,
      });

      let emailNotification = null;
      if (meetingLink || status === 'CONFIRMED') {
        emailNotification = await NotificationService.notifyBookingConfirmed({
          appointment,
          client: existingClient,
          lead,
        });
      } else {
        emailNotification = await NotificationService.notifyBookingRequested({
          appointment,
          client: existingClient,
          lead,
        });
      }

      return res.status(201).json({
        success: true,
        ok: true,
        data: { lead, appointment, emailNotification },
      });
    }

    return res.status(400).json({
      success: false,
      message: 'Invalid intake kind. Must be "contact" or "booking".',
    });
  } catch (err) {
    next(err);
  }
};

// Intake Responses
export const getIntakeResponses = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.matter_id) where.matter_id = req.query.matter_id;
    if (req.query.client_id) where.client_id = req.query.client_id;
    if (req.query.step_key) where.step_key = req.query.step_key;

    const responses = await IntakeResponse.findAll({
      where,
      include: [
        { model: Matter, as: 'matter', attributes: ['id', 'title'] },
        { model: Client, as: 'client', attributes: ['id', 'full_name', 'email'] },
      ],
      order: [['updated_at', 'DESC']],
    });
    res.json({ success: true, count: responses.length, data: responses });
  } catch (err) {
    next(err);
  }
};

export const saveIntakeResponse = async (req, res, next) => {
  try {
    const { matter_id, client_id, step_key, responses } = req.body;
    const tenant_id = req.body.tenant_id || req.tenantId;

    const [record, created] = await IntakeResponse.findOrCreate({
      where: {
        tenant_id,
        ...(matter_id ? { matter_id } : {}),
        ...(client_id ? { client_id } : {}),
        step_key,
      },
      defaults: {
        tenant_id,
        matter_id,
        client_id,
        step_key,
        responses,
        updated_at: new Date(),
      },
    });

    if (!created) {
      await record.update({ responses, updated_at: new Date() });
    }

    res.status(created ? 201 : 200).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

// Personal Injury Case Details
export const getInjuryDetailsByMatter = async (req, res, next) => {
  try {
    const details = await InjuryCaseDetail.findOne({
      where: { matter_id: req.params.matterId },
      include: [{ model: Matter, as: 'matter' }],
    });
    res.json({ success: true, data: details || null });
  } catch (err) {
    next(err);
  }
};

export const upsertInjuryDetails = async (req, res, next) => {
  try {
    const matter_id = req.params.matterId;
    const tenant_id = req.body.tenant_id || req.tenantId;

    const [detail, created] = await InjuryCaseDetail.findOrCreate({
      where: { matter_id },
      defaults: {
        ...req.body,
        matter_id,
        tenant_id,
        updated_at: new Date(),
      },
    });

    if (!created) {
      await detail.update({ ...req.body, updated_at: new Date() });
    }

    res.status(created ? 201 : 200).json({ success: true, data: detail });
  } catch (err) {
    next(err);
  }
};
