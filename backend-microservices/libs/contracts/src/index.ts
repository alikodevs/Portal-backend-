export enum DomainEvents {
  // User & Identity Service events
  TENANT_PROVISIONED = 'tenant.provisioned',
  USER_REGISTERED = 'user.registered',
  CLIENT_CREATED = 'client.created',
  PASSWORD_RESET_REQUESTED = 'auth.password_reset_requested',
  AUDIT_RECORDED = 'audit.recorded',

  // Practice Service events
  LEAD_CONVERTED = 'lead.converted',
  MATTER_CREATED = 'matter.created',
  MATTER_STAGE_CHANGED = 'matter.stage_changed',
  APPOINTMENT_BOOKED = 'appointment.booked',
  DOCUMENT_UPLOADED = 'document.uploaded',

  // Billing Service events
  INVOICE_CREATED = 'invoice.created',
  INVOICE_OVERDUE = 'invoice.overdue',
  PAYMENT_SUCCEEDED = 'payment.succeeded',
  PAYMENT_FAILED = 'payment.failed',

  // Affiliation / Sales events
  AFFILIATE_COMMISSION_EARNED = 'affiliate.commission_earned',
}

export interface DomainEventEnvelope<T = unknown> {
  eventId: string;
  eventType: DomainEvents;
  tenantId: string;
  correlationId?: string;
  occurredAt: string;
  payload: T;
}
