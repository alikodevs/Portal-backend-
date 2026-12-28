/**
 * Resolves a tenant's configured consultation fee from `Tenant.branding.consultation_pricing`.
 * Returns 0 when no pricing is configured (never a hardcoded static price).
 */
export function resolveTenantConsultationFee(tenant, appointmentType, practiceArea) {
  const pricing = tenant?.branding?.consultation_pricing || {};
  const rawType = String(appointmentType || '').toUpperCase().replace(/\s+/g, '_').replace(/-/g, '_');
  const aliasMap = {
    CONSULT: 'INITIAL_CONSULTATION',
    DOC_REVIEW: 'DOCUMENT_REVIEW',
    FOLLOW_UP: 'CASE_FOLLOWUP',
    INITIAL_CONSULTATION: 'CONSULT',
    DOCUMENT_REVIEW: 'DOC_REVIEW',
    CASE_FOLLOWUP: 'FOLLOW_UP',
  };
  const altType = aliasMap[rawType];

  if (practiceArea && typeof pricing.by_practice?.[practiceArea] === 'number') {
    return Math.max(0, pricing.by_practice[practiceArea]);
  }

  if (rawType && typeof pricing.by_type?.[rawType] === 'number') {
    return Math.max(0, pricing.by_type[rawType]);
  }
  if (altType && typeof pricing.by_type?.[altType] === 'number') {
    return Math.max(0, pricing.by_type[altType]);
  }
  if (typeof pricing.default_fee === 'number') {
    return Math.max(0, pricing.default_fee);
  }
  if (typeof tenant?.branding?.consultation_fee === 'number') {
    return Math.max(0, tenant.branding.consultation_fee);
  }
  return 0;
}
