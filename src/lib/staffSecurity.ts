export function needsStaffVerification(isStaff: boolean, assuranceLevel: string | null): boolean {
  return isStaff && assuranceLevel !== "aal2";
}