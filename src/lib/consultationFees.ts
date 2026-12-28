/**
 * Consultation & estimated case fee helpers.
 * All fees default to 0 and are configured by the attorney/firm in Settings.
 */
export const CONSULTATION_FEES = {
  CONSULT: 0,
  FOLLOW_UP: 0,
  DOC_REVIEW: 0,
} as const;

export const CASE_FEE_TYPES = [
  { key: "GREEN_CARD", label: "Green Card (I-485)" },
  { key: "CITIZENSHIP", label: "Citizenship (N-400)" },
  { key: "FAMILY_PETITION", label: "Family Petition (I-130)" },
  { key: "TPS", label: "TPS / DACA" },
  { key: "ASYLUM", label: "Asylum (I-589)" },
  { key: "OTHER_IMMIGRATION", label: "Other Immigration" },
] as const;

/**
 * Computes the consultation booking total and optional post-engagement estimate
 * strictly from the firm's backend-configured pricing (0 if not set).
 */
export function calculateTotalFee(
  appointmentType: keyof typeof CONSULTATION_FEES | string,
  _applicationType: string,
  overrideConsultationFee?: number | null,
  overrideEstimatedFilingFee?: number | null
): {
  consultationFee: number;
  applicationFee: number;
  estimatedFilingFee: number;
  total: number;
} {
  const consultationFee =
    typeof overrideConsultationFee === "number" && overrideConsultationFee >= 0
      ? overrideConsultationFee
      : 0;
  const estimatedFilingFee =
    typeof overrideEstimatedFilingFee === "number" && overrideEstimatedFilingFee >= 0
      ? overrideEstimatedFilingFee
      : 0;

  return {
    consultationFee,
    applicationFee: 0,
    estimatedFilingFee,
    total: consultationFee,
  };
}
