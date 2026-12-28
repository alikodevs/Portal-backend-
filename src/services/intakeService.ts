import httpClient from './apiClient';

export interface PublicBookingPayload {
  kind: 'booking';
  name: string;
  email: string;
  phone: string;
  appointmentType: string;
  applicationType: string;
  uscisFormCode?: string | null;
  dateTime: string;
  clientNote?: string | null;
  consultationType?: string;
  bookingDetails?: import('@/lib/api').AppointmentBookingDetails;
  paymentIntentId?: string;
}

export interface PublicContactPayload {
  kind: 'contact';
  name: string;
  email: string;
  phone?: string | null;
  caseType?: string | null;
  message: string;
}

export const intakeService = {
  submitPublic: (data: PublicBookingPayload | PublicContactPayload) =>
    httpClient.post('/intakes/public', data, { access: 'public' }),

  getIntakes: () =>
    httpClient.get<unknown[]>('/intakes'),
};

export default intakeService;
