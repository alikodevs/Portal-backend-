import httpClient from '@/shared/api';
import { Tables, TablesInsert, TablesUpdate } from '@/types/database';

export type Invoice = Tables<'invoices'> & {
  remaining_cents?: number;
  hosted_state?: 'PREPARING' | 'DRAFT' | 'ISSUED' | 'PAID' | 'REVIEW' | null;
  hosted_available?: boolean;
  client?: Tables<'clients'>;
  matter?: Tables<'matters'>;
  payments?: Tables<'payments'>[];
  payment_plan?: Tables<'payment_plans'>;
};

export type Payment = Tables<'payments'>;
export type PaymentPlan = Tables<'payment_plans'>;

export const billingService = {
  getInvoices: (params?: Record<string, unknown>) =>
    httpClient.get<Invoice[]>('/invoices', params),

  getInvoiceById: (id: string) =>
    httpClient.get<Invoice>(`/invoices/${id}`),

  createInvoice: (data: TablesInsert<'invoices'>) =>
    httpClient.post<Invoice>('/invoices', data),

  updateInvoice: (id: string, data: TablesUpdate<'invoices'>) =>
    httpClient.put<Invoice>(`/invoices/${id}`, data),

  deleteInvoice: (id: string) =>
    httpClient.delete(`/invoices/${id}`),

  createCheckoutSession: (invoiceId: string) =>
    httpClient.post<{ url: string; sessionId?: string; mode?: string }>(`/invoices/${invoiceId}/checkout`),

  hostedInvoice: (id: string, action: 'draft' | 'publish') =>
    httpClient.post<{ state: string }>(`/invoices/${id}/stripe/${action}`, {}),

  resolveInvoiceReview: (id: string, code: string) =>
    httpClient.post<{ state: 'ISSUED' | 'PAID' }>(`/invoices/${id}/stripe/resolve-review`, { code }),

  getStripeConfig: () =>
    httpClient.get<{ configured: boolean; publishableKey: string | null; stripeAccount?: string }>('/payments/stripe/config', undefined, { access: 'public' }),

  createStripePaymentIntent: (payload: {
    amount: number;
    currency?: string;
    description?: string;
    email?: string;
    invoice_id?: string;
    appointment_id?: string;
  }) =>
    httpClient.post<{
      paymentIntentId: string;
      clientSecret: string;
      amount: number;
      currency: string;
      status: string;
    }>('/payments/stripe/create-payment-intent', payload, { access: payload.invoice_id || payload.appointment_id ? 'portal' : 'public' }),

  createPublicBookingStripeSession: (payload: Record<string, unknown>) =>
    httpClient.post<{ url: string; sessionId: string }>('/payments/stripe/public-booking-session', payload, { access: 'public' }),

  verifyStripeSession: (sessionId: string) =>
    httpClient.post<{
      appointment?: { id: string; status: string; payment_status: string };
      emailNotification?: { sent?: boolean; success?: boolean };
    }>('/payments/stripe/verify-session', { session_id: sessionId }, { access: 'public' }),

  getPayments: (params?: Record<string, unknown>) =>
    httpClient.get<Payment[]>('/payments', params),

  createPayment: (data: TablesInsert<'payments'>) =>
    httpClient.post<Payment>('/payments', data),

  getPaymentPlans: (params?: Record<string, unknown>) =>
    httpClient.get<PaymentPlan[]>('/payments/plans', params),

  createPaymentPlan: (data: TablesInsert<'payment_plans'>) =>
    httpClient.post<PaymentPlan>('/payments/plans', data),

  getReceipt: (invoiceId: string) =>
    httpClient.blob(`/invoices/${encodeURIComponent(invoiceId)}/receipt`),
};

export default billingService;
