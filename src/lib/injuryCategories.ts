// Injury sub-categories for Personal Injury practice area.
// Each category has its own document checklist and intake questions.

import { DocumentType } from "./types";

export type InjuryCategoryKey =
  | "AUTO_ACCIDENT"
  | "MEDICAL_MALPRACTICE"
  | "WORK_INJURY"
  | "OTHER_INJURY";

export interface ChecklistItem {
  /** Stable key for this checklist item */
  key: string;
  /** User-facing label */
  label: string;
  /** Existing DocumentType enum value to tag the upload with */
  documentType: DocumentType;
  /** Whether this item is required */
  required?: boolean;
  /** Optional guidance description */
  description?: string;
}

export interface InjuryCategory {
  key: InjuryCategoryKey;
  label: string;
  shortLabel: string;
  description: string;
  checklist: ChecklistItem[];
  intakeQuestions: IntakeQuestion[];
}

export type IntakeQuestion =
  | { key: string; label: string; type: "text"; placeholder?: string }
  | { key: string; label: string; type: "textarea"; placeholder?: string; rows?: number }
  | { key: string; label: string; type: "date" }
  | { key: string; label: string; type: "yesno" };

export const INJURY_CATEGORIES: Record<InjuryCategoryKey, InjuryCategory> = {
  AUTO_ACCIDENT: {
    key: "AUTO_ACCIDENT",
    label: "Auto Accident",
    shortLabel: "Auto",
    description: "Car, truck, motorcycle, rideshare, or pedestrian accidents.",
    checklist: [
      { key: "drivers_license", label: "Driver's License", documentType: DocumentType.NATIONAL_ID },
      { key: "insurance_card", label: "Insurance Card", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "police_report", label: "Police Report", documentType: DocumentType.POLICE_REPORTS },
      { key: "accident_photos", label: "Accident Scene Photos", documentType: DocumentType.PHOTOS },
      { key: "vehicle_damage_photos", label: "Vehicle Damage Photos", documentType: DocumentType.PHOTOS },
      { key: "medical_bills", label: "Medical Bills", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "medical_records", label: "Medical Records", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "er_documents", label: "Emergency Room Documents", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "pt_records", label: "Physical Therapy Records", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "witness_info", label: "Witness Information", documentType: DocumentType.AFFIDAVITS },
      { key: "supporting_evidence", label: "Other Supporting Evidence", documentType: DocumentType.EVIDENCE_SUPPORTING },
      { key: "other", label: "Other / Not sure", documentType: DocumentType.OTHER },
    ],
    intakeQuestions: [
      { key: "accident_date", label: "Date of accident", type: "date" },
      { key: "accident_location", label: "Location of accident", type: "text", placeholder: "City, intersection, highway, etc." },
      { key: "accident_description", label: "Briefly describe what happened", type: "textarea", rows: 4 },
      { key: "vehicle_type", label: "Type of vehicle you were in", type: "text", placeholder: "Sedan, SUV, motorcycle, pedestrian..." },
      { key: "other_party_insurance", label: "Other driver's insurance company (if known)", type: "text" },
      { key: "your_insurance", label: "Your insurance company", type: "text" },
      { key: "police_called", label: "Was a police report filed?", type: "yesno" },
      { key: "received_treatment", label: "Have you received medical treatment?", type: "yesno" },
      { key: "current_provider", label: "Current treating doctor or facility", type: "text" },
      { key: "injury_summary", label: "Describe your injuries", type: "textarea", rows: 3 },
    ],
  },
  MEDICAL_MALPRACTICE: {
    key: "MEDICAL_MALPRACTICE",
    label: "Medical Mistake / Malpractice",
    shortLabel: "Medical",
    description: "Surgical errors, misdiagnosis, birth injuries, hospital negligence.",
    checklist: [
      { key: "medical_records", label: "Medical Records", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "discharge_papers", label: "Hospital Discharge Papers", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "doctor_notes", label: "Doctor Notes", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "prescriptions", label: "Prescription Records", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "medical_bills", label: "Medical Bills", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "injury_photos", label: "Photos of Injury or Condition", documentType: DocumentType.PHOTOS },
      { key: "timeline", label: "Timeline of Medical Events", documentType: DocumentType.AFFIDAVITS },
      { key: "providers_list", label: "Names of Providers / Facilities", documentType: DocumentType.AFFIDAVITS },
      { key: "insurance_docs", label: "Insurance Documents", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "supporting_evidence", label: "Other Supporting Evidence", documentType: DocumentType.EVIDENCE_SUPPORTING },
      { key: "other", label: "Other / Not sure", documentType: DocumentType.OTHER },
    ],
    intakeQuestions: [
      { key: "incident_date", label: "Approximate date of the medical incident", type: "date" },
      { key: "facility_name", label: "Hospital or clinic name", type: "text" },
      { key: "provider_names", label: "Names of doctors or providers involved", type: "textarea", rows: 2 },
      { key: "treatment_received", label: "What treatment or procedure was performed?", type: "textarea", rows: 3 },
      { key: "what_went_wrong", label: "What do you believe went wrong?", type: "textarea", rows: 4 },
      { key: "current_condition", label: "Your current medical condition", type: "textarea", rows: 3 },
      { key: "second_opinion", label: "Have you obtained a second medical opinion?", type: "yesno" },
      { key: "ongoing_treatment", label: "Are you currently receiving treatment?", type: "yesno" },
    ],
  },
  WORK_INJURY: {
    key: "WORK_INJURY",
    label: "Work Injury / Occupational Disease",
    shortLabel: "Work",
    description: "Workplace accidents, repetitive injuries, occupational illness.",
    checklist: [
      { key: "employer_info", label: "Employer Information", documentType: DocumentType.EMPLOYMENT_RECORDS },
      { key: "incident_report", label: "Incident Report", documentType: DocumentType.POLICE_REPORTS },
      { key: "wc_documents", label: "Workers' Compensation Documents", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "medical_records", label: "Medical Records", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "medical_bills", label: "Medical Bills", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "workplace_photos", label: "Workplace Injury Photos", documentType: DocumentType.PHOTOS },
      { key: "pay_stubs", label: "Pay Stubs / Wage Records", documentType: DocumentType.EMPLOYMENT_RECORDS },
      { key: "witness_info", label: "Witness Information", documentType: DocumentType.AFFIDAVITS },
      { key: "osha_reports", label: "OSHA or Safety Reports", documentType: DocumentType.EVIDENCE_SUPPORTING },
      { key: "supporting_evidence", label: "Other Supporting Evidence", documentType: DocumentType.EVIDENCE_SUPPORTING },
      { key: "other", label: "Other / Not sure", documentType: DocumentType.OTHER },
    ],
    intakeQuestions: [
      { key: "injury_date", label: "Date of injury or first symptoms", type: "date" },
      { key: "employer_name", label: "Employer name", type: "text" },
      { key: "job_title", label: "Your job title", type: "text" },
      { key: "incident_location", label: "Where did the injury occur?", type: "text" },
      { key: "incident_description", label: "Describe what happened", type: "textarea", rows: 4 },
      { key: "reported_to_employer", label: "Did you report it to your employer?", type: "yesno" },
      { key: "report_date", label: "Date reported (if yes)", type: "date" },
      { key: "wc_claim_filed", label: "Have you filed a workers' compensation claim?", type: "yesno" },
      { key: "current_work_status", label: "Are you currently working?", type: "text", placeholder: "Full duty, light duty, off work..." },
      { key: "injury_summary", label: "Describe your injuries", type: "textarea", rows: 3 },
    ],
  },
  OTHER_INJURY: {
    key: "OTHER_INJURY",
    label: "Other Personal Injury",
    shortLabel: "Other",
    description: "Slip and fall, dog bites, premises liability, assault, product liability.",
    checklist: [
      { key: "injury_photos", label: "Injury Photos", documentType: DocumentType.PHOTOS },
      { key: "incident_photos", label: "Incident Scene Photos", documentType: DocumentType.PHOTOS },
      { key: "medical_records", label: "Medical Records", documentType: DocumentType.MEDICAL_RECORDS },
      { key: "medical_bills", label: "Medical Bills", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "incident_report", label: "Police or Incident Report", documentType: DocumentType.POLICE_REPORTS },
      { key: "insurance_communication", label: "Insurance Communication", documentType: DocumentType.FINANCIAL_DOCUMENTS },
      { key: "witness_info", label: "Witness Information", documentType: DocumentType.AFFIDAVITS },
      { key: "supporting_evidence", label: "Evidence / Supporting Documents", documentType: DocumentType.EVIDENCE_SUPPORTING },
      { key: "other", label: "Other / Not sure", documentType: DocumentType.OTHER },
    ],
    intakeQuestions: [
      { key: "incident_date", label: "Date of incident", type: "date" },
      { key: "incident_location", label: "Where did it happen?", type: "text" },
      { key: "incident_description", label: "Describe what happened", type: "textarea", rows: 4 },
      { key: "responsible_party", label: "Who do you believe is responsible?", type: "text" },
      { key: "report_filed", label: "Was a police or incident report filed?", type: "yesno" },
      { key: "received_treatment", label: "Have you received medical treatment?", type: "yesno" },
      { key: "current_provider", label: "Current treating doctor or facility", type: "text" },
      { key: "injury_summary", label: "Describe your injuries", type: "textarea", rows: 3 },
    ],
  },
};

export const INJURY_CATEGORY_LIST: InjuryCategory[] = Object.values(INJURY_CATEGORIES);
