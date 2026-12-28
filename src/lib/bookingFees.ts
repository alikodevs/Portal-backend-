// Legacy fee estimates; final booking fees require firm configuration.
// Consultation fee structure
export const CONSULTATION_FEES = {
  CONSULT: 150,
  FOLLOW_UP: 75,
  DOC_REVIEW: 100,
} as const;

// Application processing fees by case type
export const APPLICATION_FEES = {
  GREEN_CARD: 500,
  CITIZENSHIP: 400,
  TPS: 250,
  FAMILY_PETITION: 450,
  ASYLUM: 350,
  OTHER_IMMIGRATION: 300,
  PERSONAL_INJURY: 0, // Contingency based
  NOT_SURE: 150,
} as const;

export function calculateTotalFee(
  appointmentType: keyof typeof CONSULTATION_FEES,
  applicationType: keyof typeof APPLICATION_FEES
): { consultationFee: number; applicationFee: number; total: number } {
  const consultationFee = CONSULTATION_FEES[appointmentType] || 150;
  const applicationFee = APPLICATION_FEES[applicationType] || 0;
  
  return {
    consultationFee,
    applicationFee,
    total: consultationFee + applicationFee,
  };
}

