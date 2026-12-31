import httpClient from './apiClient';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Appointment = Tables<'appointments'> & {
  client?: Tables<'clients'>;
  lead?: Tables<'leads'>;
  matter?: Tables<'matters'>;
  invoice?: Tables<'invoices'>;
  payment?: Tables<'payments'>;
  reference_number?: string;
  consultation_fee?: number;
  consultation_type?: 'VIDEO' | 'IN_PERSON' | 'PHONE';
  payment_status?: 'UNPAID' | 'PENDING' | 'PAID' | 'REFUND_PENDING' | 'REFUNDED';
  meeting_link?: string;
  reschedule_count?: number;
};

export interface AppointmentQueryParams {
  status?: string;
  client_id?: string;
  matter_id?: string;
  date_from?: string;
  date_to?: string;
  reference_number?: string;
}

export const appointmentService = {
  getAppointments: (params?: AppointmentQueryParams) =>
    httpClient.get<Appointment[]>('/appointments', params),

  getAppointmentById: (id: string) =>
    httpClient.get<Appointment>(`/appointments/${id}`),

  createAppointment: (data: TablesInsert<'appointments'>) =>
    httpClient.post<Appointment>('/appointments', data),

  updateAppointment: (id: string, data: TablesUpdate<'appointments'>) =>
    httpClient.put<Appointment>(`/appointments/${id}`, data),

  deleteAppointment: (id: string) =>
    httpClient.delete(`/appointments/${id}`),

  // Consultation End-to-End Lifecycle Operations
  acceptAppointment: (id: string) =>
    httpClient.patch<Appointment>(`/appointments/${id}/accept`),

  checkoutAppointment: (id: string) =>
    httpClient.post<{ url?: string; mode?: string }>(`/appointments/${id}/checkout`),

  rescheduleAppointment: (id: string, payload: { proposedDateTime: string; reason?: string; proposedBy?: string }) =>
    httpClient.post<any>(`/appointments/${id}/reschedule`, payload),

  acceptReschedule: (id: string) =>
    httpClient.patch<any>(`/appointments/${id}/reschedule/accept`),

  cancelAppointment: (id: string, reason?: string) =>
    httpClient.post<Appointment>(`/appointments/${id}/cancel`, { reason }),

  reportNoShow: (id: string, payload?: { reason?: string; reportedBy?: string; faultParty?: string }) =>
    httpClient.post<any>(`/appointments/${id}/no-show`, payload || {}),

  convertToMatter: (id: string, payload?: { caseType?: string; title?: string; retainerAmount?: number }) =>
    httpClient.post<any>(`/appointments/${id}/convert-to-matter`, payload || {}),

  sendMeetingLinkEmail: (id: string) =>
    httpClient.post<any>(`/appointments/${id}/send-meeting-email`),
};

export default appointmentService;
