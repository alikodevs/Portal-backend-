import cron from 'node-cron';
import { Op } from 'sequelize';
import { Appointment, Client, Lead, Tenant } from '../models/index.js';
import NotificationService from './notificationService.js';
import { emitNotification } from '../controllers/notificationController.js';

export async function runAppointmentReminderCheck() {
  const now = new Date();
  const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const upcoming = await Appointment.findAll({
    where: {
      status: { [Op.in]: ['CONFIRMED', 'BOOKED'] },
      reminder_sent_at: null,
      date_time: { [Op.gt]: now, [Op.lte]: cutoff },
    },
    include: [
      { model: Client, as: 'client' },
      { model: Lead, as: 'lead' },
    ],
  });

  let sentCount = 0;
  for (const apt of upcoming) {
    const tenant = apt.tenant_id ? await Tenant.findByPk(apt.tenant_id) : null;
    const emailRes = await NotificationService.sendAppointmentReminderEmail({
      appointment: apt,
      client: apt.client,
      lead: apt.lead,
      tenant,
    });
    if (apt.client_id) {
      await emitNotification({
        tenant_id: apt.tenant_id,
        recipient_type: 'CLIENT',
        recipient_id: apt.client_id,
        type: 'appointment',
        title: 'Upcoming Consultation Reminder',
        description: `Consultation ${apt.reference_number || ''} starts within 24 hours.`,
        link: '/client/appointments',
      });
    }
    if (emailRes?.success) {
      sentCount += 1;
    }
    await apt.update({ reminder_sent_at: new Date() });
  }

  return { checked: upcoming.length, sentCount };
}

export function startAppointmentReminderScheduler() {
  const expr = cron.validate(process.env.APPOINTMENT_CRON_EXPRESSION || '')
    ? process.env.APPOINTMENT_CRON_EXPRESSION
    : '*/15 * * * *';

  const runSafely = async () => {
    try {
      const res = await runAppointmentReminderCheck();
      if (res.sentCount > 0) {
        console.log(`[AppointmentCron] Sent ${res.sentCount} consultation reminder(s).`);
      }
    } catch (err) {
      console.error('[AppointmentCron] Reminder check failed:', err.message);
    }
  };

  const initialTimer = setTimeout(runSafely, 8000);
  const task = cron.schedule(expr, runSafely);

  return () => {
    clearTimeout(initialTimer);
    task.stop();
  };
}

export default {
  runAppointmentReminderCheck,
  startAppointmentReminderScheduler,
};

