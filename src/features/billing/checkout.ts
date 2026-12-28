import appointmentService from '@/services/appointmentService';
import billingService from '@/services/billingService';

export type CheckoutKind = 'invoice' | 'appointment';

export function confirmedAppointment(appointment: { status?: string; payment_status?: string }) {
  return appointment.status === 'CONFIRMED' && appointment.payment_status === 'PAID';
}

// Return URLs trigger a read only. The gateway owns payment settlement.
export async function readCheckoutStatus(kind: CheckoutKind, id: string) {
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('Missing or invalid checkout reference');
  if (kind === 'invoice') {
    const invoice = await billingService.getInvoiceById(id);
    return invoice.id === id && invoice.status === 'PAID';
  }
  const appointment = await appointmentService.getAppointmentById(id);
  return appointment.id === id && confirmedAppointment(appointment);
}

export async function startCheckout(kind: CheckoutKind, id: string) {
  const session = kind === 'invoice'
    ? await billingService.createCheckoutSession(id)
    : await appointmentService.checkoutAppointment(id);
  if (session.mode !== 'stripe' || !session.url) throw new Error('Online checkout is unavailable.');
  const url = new URL(session.url);
  if (url.protocol !== 'https:') throw new Error('Invalid checkout location.');
  return url.href;
}
