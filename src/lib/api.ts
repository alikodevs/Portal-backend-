import { z } from "zod";
import { intakeService, uscisFormService } from "@/services";

export interface AppointmentBookingDetails {
  otherPartyName?: string;
  clientState?: string;
  practiceArea?: string;
  extraAnswers?: Record<string, string>;
  disclaimerAccepted?: boolean;
  noRepresentationAcknowledged?: boolean;
}

export interface AppointmentData {
  appointmentType: string;
  applicationType: string;
  uscisFormCode?: string;
  dateTime: Date;
  clientNote?: string;
  name: string;
  email: string;
  phone: string;
  consultationType?: "VIDEO" | "IN_PERSON" | "PHONE";
  paymentIntentId?: string;
  bookingDetails?: AppointmentBookingDetails;
}

const appointmentSchema = z.object({
  appointmentType: z.string().trim().min(1).max(50),
  applicationType: z.string().trim().min(1).max(50),
  uscisFormCode: z.string().trim().max(20).optional(),
  dateTime: z.date(),
  clientNote: z.string().trim().max(2000).optional(),
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Invalid email").max(255),
  phone: z.string().trim().min(5, "Phone required").max(30),
  consultationType: z.enum(["VIDEO", "IN_PERSON", "PHONE"]).optional(),
  paymentIntentId: z.string().optional(),
  bookingDetails: z
    .object({
      otherPartyName: z.string().trim().max(200).optional(),
      clientState: z.string().trim().max(120).optional(),
      practiceArea: z.string().trim().max(120).optional(),
      extraAnswers: z.record(z.string().trim().max(300)).optional(),
      disclaimerAccepted: z.boolean().optional(),
      noRepresentationAcknowledged: z.boolean().optional(),
    })
    .optional(),
});

export async function createAppointment(data: AppointmentData) {
  const parsed = appointmentSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid input");
  }
  const p = parsed.data;

  try {
    return await intakeService.submitPublic({
      kind: "booking",
      name: p.name,
      email: p.email,
      phone: p.phone,
      appointmentType: p.appointmentType,
      applicationType: p.applicationType,
      uscisFormCode: p.uscisFormCode || null,
      dateTime: p.dateTime.toISOString(),
      clientNote: p.clientNote || null,
      consultationType: p.consultationType || "VIDEO",
      paymentIntentId: p.paymentIntentId,
      bookingDetails: p.bookingDetails,
    });
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "Unable to complete booking. Please try again or contact us directly.");
  }
}

export interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
  caseType?: string;
  message: string;
}

const contactSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Invalid email").max(255),
  phone: z.string().trim().max(30).optional(),
  caseType: z.string().trim().max(50).optional(),
  message: z.string().trim().min(5, "Message is required").max(5000),
});

export async function submitContactForm(data: ContactFormData) {
  const parsed = contactSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid input");
  }
  const p = parsed.data;

  try {
    return await intakeService.submitPublic({
      kind: "contact",
      name: p.name,
      email: p.email,
      phone: p.phone || null,
      caseType: p.caseType || null,
      message: p.message,
    });
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "Unable to send message. Please try again later.");
  }
}

export async function getUSCISForms() {
  return await uscisFormService.getForms();
}

export async function getUSCISFormsByCaseType(caseType: string) {
  return await uscisFormService.getForms(caseType);
}
