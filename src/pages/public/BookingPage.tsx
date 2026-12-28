import { confirmedAppointment } from "@/features/billing/checkout";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, ArrowLeft, Check, CreditCard, Video, ExternalLink, Copy, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { caseTypeLabels, appointmentTypeLabels } from "@/lib/types";
import { DISCLAIMERS } from "@/lib/constants";
import { createAppointment, getUSCISForms } from "@/lib/api";
import { useMutation, useQuery } from "@tanstack/react-query";
const PaymentForm = lazy(() => import("@/components/payment/PaymentForm"));
import billingService from "@/services/billingService";
import { calculateTotalFee, CONSULTATION_FEES } from "@/lib/consultationFees";
import { VideoMeetingModal } from "@/components/appointments/VideoMeetingModal";
import { CANONICAL_PRACTICE_LIST } from "@/lib/practiceRegistry";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { useClientMatters } from "@/hooks/useClientData";
import { Checkbox } from "@/components/ui/checkbox";

const PRACTICE_BOOKING_OPTIONS: Record<
  string,
  {
    fee?: number;
    hint: string;
    caseTypes: { value: string; label: string }[];
    extraFields: { key: string; label: string; placeholder: string; type?: string }[];
  }
> = {
  immigration: {
    hint: "e.g. Adjustment of status, family petition, naturalization...",
    caseTypes: [
      { value: "GREEN_CARD", label: "Green Card / Adjustment of Status" },
      { value: "FAMILY_PETITION", label: "Family Petition (I-130)" },
      { value: "CITIZENSHIP", label: "Citizenship / Naturalization (N-400)" },
      { value: "ASYLUM", label: "Asylum (I-589)" },
      { value: "TPS", label: "TPS / DACA" },
      { value: "OTHER_IMMIGRATION", label: "Other Immigration Matter" },
    ],
    extraFields: [],
  },
  personal_injury: {
    hint: "e.g. Auto collision, slip and fall, medical malpractice...",
    caseTypes: [
      { value: "PERSONAL_INJURY", label: "Auto / Truck / Motorcycle Accident" },
      { value: "PERSONAL_INJURY_PREMISES", label: "Premises Liability / Slip & Fall" },
      { value: "PERSONAL_INJURY_MED", label: "Medical Malpractice" },
      { value: "PERSONAL_INJURY_OTHER", label: "Other Injury Claim" },
    ],
    extraFields: [
      { key: "incidentDate", label: "Date of Accident / Incident", placeholder: "", type: "date" },
      { key: "county", label: "County / City", placeholder: "e.g. King County, WA" },
    ],
  },
  family: {
    hint: "e.g. Divorce, parenting plan, child support, protection order...",
    caseTypes: [
      { value: "GENERAL_LEGAL", label: "Divorce / Dissolution" },
      { value: "FAMILY_CUSTODY", label: "Parenting Plan / Custody" },
      { value: "FAMILY_SUPPORT", label: "Child Support" },
      { value: "FAMILY_OTHER", label: "Other Family Law Matter" },
    ],
    extraFields: [
      { key: "county", label: "County / State", placeholder: "e.g. King County, WA" },
      { key: "childrenInvolved", label: "Children Involved?", placeholder: "Yes / No" },
    ],
  },
  criminal: {
    hint: "e.g. DUI, misdemeanor, felony, court date...",
    caseTypes: [
      { value: "GENERAL_LEGAL", label: "DUI / Traffic Offense" },
      { value: "CRIMINAL_MISDEMEANOR", label: "Misdemeanor" },
      { value: "CRIMINAL_FELONY", label: "Felony / Other Charge" },
    ],
    extraFields: [
      { key: "courtDate", label: "Next Court Date (if any)", placeholder: "", type: "date" },
      { key: "county", label: "Court / County", placeholder: "e.g. Seattle Municipal Court" },
    ],
  },
  business: {
    hint: "e.g. LLC formation, contract review, commercial dispute...",
    caseTypes: [{ value: "GENERAL_LEGAL", label: "Business Formation / Contracts / Disputes" }],
    extraFields: [{ key: "county", label: "State of Formation / Operation", placeholder: "e.g. Washington" }],
  },
  real_estate: {
    hint: "e.g. Purchase/sale, landlord-tenant, lease or title dispute...",
    caseTypes: [{ value: "GENERAL_LEGAL", label: "Real Estate / Landlord-Tenant" }],
    extraFields: [{ key: "county", label: "Property City / County", placeholder: "e.g. Seattle, WA" }],
  },
  estate_planning: {
    hint: "e.g. Will, revocable living trust, power of attorney, probate...",
    caseTypes: [{ value: "GENERAL_LEGAL", label: "Wills, Trusts & Probate" }],
    extraFields: [{ key: "county", label: "State of Residence", placeholder: "e.g. Washington" }],
  },
  employment: {
    hint: "e.g. Wrongful termination, discrimination, severance review...",
    caseTypes: [{ value: "GENERAL_LEGAL", label: "Employment / Workplace Matter" }],
    extraFields: [{ key: "county", label: "State of Employment", placeholder: "e.g. Washington" }],
  },
  not_sure: {
    hint: "Briefly describe what you need help with...",
    caseTypes: [{ value: "NOT_SURE", label: "Not sure — general consultation" }],
    extraFields: [{ key: "county", label: "City / State", placeholder: "e.g. Seattle, WA" }],
  },
};

const timeSlots = [
  "9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
  "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM", "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM"
];

const consultationFormatLabels: Record<string, string> = {
  VIDEO: "Video Meeting (Online Room)",
  IN_PERSON: "In-Person Office Visit",
  PHONE: "Phone Call",
};

type BookingResponse = {
  appointment?: BookedAppointment;
  emailNotification?: { sent?: boolean; success?: boolean };
  data?: {
    appointment?: BookedAppointment;
    emailNotification?: { sent?: boolean; success?: boolean };
  };
};

type BookedAppointment = {
  status?: string;
  payment_status?: string;
  reference_number?: string;
  meeting_link?: string;
  date_time?: string;
  consultation_type?: string;
  emailSent?: boolean;
  lead?: { full_name?: string; email?: string };
  [key: string]: unknown;
};

function confirmedBooking(response: BookingResponse): BookedAppointment {
  const booking = response?.data ?? response;
  const appointment = booking?.appointment;
  if (!appointment?.id || !confirmedAppointment(appointment)) {
    throw new Error("Booking confirmation is pending. Contact support before attempting payment again.");
  }
  const notification = booking.emailNotification;
  return { ...appointment, emailSent: Boolean(notification?.sent || notification?.success) };
}

type UscisFormSummary = {
  code: string;
  name: string;
  related_case_types?: string[];
};

const BookingPage = () => {
  const { toast } = useToast();
  const { user } = useAuth();
  const { branding } = useTenant();

  useEffect(() => {
    document.title = `Book Consultation · ${branding.firm_name || "Practice Portal"}`;
  }, [branding.firm_name]);
  const { data: clientMatters = [] } = useClientMatters();
  const hasOpenMatter =
    Boolean(user && user.role === "CLIENT") &&
    clientMatters.some((m: { stage?: string; current_stage_key?: string }) => m.stage !== "CLOSED" && m.current_stage_key !== "closed");
  const [params, setParams] = useSearchParams();
  const [step, setStep] = useState(1);
  const [needsReview, setNeedsReview] = useState(false);
  const [bookedAppointment, setBookedAppointment] = useState<BookedAppointment | null>(null);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [practiceArea, setPracticeArea] = useState("");
  const [otherPartyName, setOtherPartyName] = useState("");
  const [clientState, setClientState] = useState("");
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [extraAnswers, setExtraAnswers] = useState<Record<string, string>>({});
  const timeZoneName = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";

  const { mutate: verifyCheckout, isPending: isVerifyingCheckout } = useMutation({
    mutationFn: async (id: string) => confirmedBooking(await billingService.verifyStripeSession(id)),
    onSuccess: (appointment) => {
      setBookedAppointment(appointment);

      setFormData((prev) => ({
        ...prev,
        name: appointment.lead?.full_name || prev.name,
        email: appointment.lead?.email || prev.email,
        consultationType: appointment.consultation_type || prev.consultationType,
      }));
    },
    onError: () => setNeedsReview(true),
  });

  const handledSession = useRef<string | null>(null);
  useEffect(() => {
    const sessionId = params.get("session_id");
    const next = new URLSearchParams(params);
    if (params.get("stripe_paid") === "1" && sessionId) {
      if (handledSession.current === sessionId) return;
      handledSession.current = sessionId;
      verifyCheckout(sessionId);
      next.delete("stripe_paid");
      next.delete("session_id");
    } else if (params.get("canceled") === "1") {
      toast({ title: "Stripe payment canceled", variant: "destructive" });
      next.delete("canceled");
    } else return;
    setParams(next, { replace: true });
  }, [params, setParams, toast, verifyCheckout]);

  const [formData, setFormData] = useState({
    appointmentType: "",
    applicationType: "",
    consultationType: "VIDEO",
    uscisForm: "",
    date: "",
    time: "",
    name: "",
    email: "",
    phone: "",
    notes: "",
  });

  const { data: uscisFormsData } = useQuery({
    queryKey: ["uscis-forms"],
    queryFn: getUSCISForms,
  });

  const filteredForms =
    uscisFormsData?.filter(
      (form: UscisFormSummary) =>
        !formData.applicationType ||
        form.related_case_types?.includes(formData.applicationType)
    ) || [];

  const configuredPricing = branding.consultation_pricing || {};
  const aliasMap: Record<string, string> = {
    CONSULT: "INITIAL_CONSULTATION",
    DOC_REVIEW: "DOCUMENT_REVIEW",
    FOLLOW_UP: "CASE_FOLLOWUP",
  };
  const altType = aliasMap[formData.appointmentType];
  const configuredTypeFee =
    formData.appointmentType && typeof configuredPricing.by_type?.[formData.appointmentType] === "number"
      ? configuredPricing.by_type[formData.appointmentType]
      : altType && typeof configuredPricing.by_type?.[altType] === "number"
      ? configuredPricing.by_type[altType]
      : undefined;

  const practiceSpecificFee =
    practiceArea && typeof configuredPricing.by_practice?.[practiceArea] === "number"
      ? configuredPricing.by_practice[practiceArea]
      : undefined;

  const practiceOverrideFee =
    practiceSpecificFee !== undefined
      ? practiceSpecificFee
      : configuredTypeFee !== undefined
      ? configuredTypeFee
      : typeof configuredPricing.default_fee === "number"
      ? configuredPricing.default_fee
      : undefined;

  const configuredCaseFee =
    formData.applicationType &&
    typeof configuredPricing.application_fees?.[formData.applicationType] === "number" &&
    configuredPricing.application_fees[formData.applicationType] > 0
      ? configuredPricing.application_fees[formData.applicationType]
      : practiceArea && typeof configuredPricing.application_fees?.[practiceArea] === "number"
      ? configuredPricing.application_fees[practiceArea]
      : 0;

  const fees =
    formData.appointmentType && formData.applicationType
      ? calculateTotalFee(
          formData.appointmentType as keyof typeof CONSULTATION_FEES,
          formData.applicationType,
          practiceOverrideFee,
          configuredCaseFee
        )
      : { consultationFee: 0, applicationFee: 0, estimatedFilingFee: 0, total: 0 };

  const isFreeConsultation = fees.total <= 0;

  const buildSelectedDateTime = () => {
    const [hours, minutes] = formData.time.replace(" AM", "").replace(" PM", "").split(":");
    let hour = parseInt(hours);
    if (formData.time.includes("PM") && hour !== 12) hour += 12;
    if (formData.time.includes("AM") && hour === 12) hour = 0;

    const dateTime = new Date(formData.date);
    dateTime.setHours(hour, parseInt(minutes || "0"), 0, 0);
    return dateTime;
  };

  const buildBookingDetails = () => ({
    otherPartyName: otherPartyName || undefined,
    clientState: clientState || undefined,
    practiceArea: practiceArea || undefined,
    extraAnswers: Object.fromEntries(
      Object.entries(extraAnswers).filter(([, v]) => Boolean(v && v.trim()))
    ),
    disclaimerAccepted,
    noRepresentationAcknowledged: disclaimerAccepted,
  });

  const bookingMutation = useMutation({
    mutationFn: async (paymentIntentId?: string) => {
      const dateTime = buildSelectedDateTime();
      const response = await createAppointment({
        appointmentType: formData.appointmentType,
        applicationType: formData.applicationType,
        uscisFormCode: formData.uscisForm || undefined,
        dateTime,
        clientNote: formData.notes || undefined,
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        consultationType: formData.consultationType as "VIDEO" | "IN_PERSON" | "PHONE",
        paymentIntentId,
        bookingDetails: buildBookingDetails(),
      });
      return confirmedBooking(response as BookingResponse);
    },
    onSuccess: (appt) => {
      try {
        localStorage.setItem(
          "pp_last_booking",
          JSON.stringify({ practiceArea, caseType: formData.applicationType })
        );
      } catch {
        // Booking success must not depend on local storage availability.
      }

      const refNum = appt.reference_number;
      setBookedAppointment(appt);

      toast({
        title: "Consultation Confirmed!",
        description: refNum
          ? `Reference #${refNum}. Your video meeting link is ready.`
          : "Your consultation is confirmed.",
      });
    },
    onError: (error, paymentIntentId) => {
      if (paymentIntentId) setNeedsReview(true);

      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to complete booking. Please contact us directly.",
        variant: "destructive",
      });
    },
  });

  const isSubmitting = isVerifyingCheckout || bookingMutation.isPending;

  const handlePaymentSuccess = (result?: { paymentIntentId?: string; transactionId?: string }) => {
    const id = result?.paymentIntentId || result?.transactionId;
    if (!id) {
      setNeedsReview(true);
      return;
    }
    handleFinalSubmit(id);
  };

  const handleStripeHostedCheckout = async () => {
    const dateTime = buildSelectedDateTime();
    const res = await billingService.createPublicBookingStripeSession({
      appointmentType: formData.appointmentType,
      applicationType: formData.applicationType,
      uscisFormCode: formData.uscisForm || undefined,
      dateTime: dateTime.toISOString(),
      clientNote: formData.notes || undefined,
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      consultationType: formData.consultationType,
      bookingDetails: buildBookingDetails(),
    });
    if (!res?.url) throw new Error("Unable to start Stripe Checkout session.");
    window.location.href = res.url;
  };

  const handlePaymentError = (error: string) => {
    toast({
      title: "Payment Failed",
      description: error,
      variant: "destructive",
    });
  };

  const handleFinalSubmit = (paymentIntentId?: string) => {
    if (isSubmitting || needsReview || (!isFreeConsultation && !paymentIntentId)) return;

    bookingMutation.mutate(paymentIntentId);
  };

  const canProceedStep1 = Boolean(formData.appointmentType && practiceArea && formData.applicationType);
  const canProceedStep2 = Boolean(formData.date && formData.time);
  const canProceedStep3 = Boolean(formData.name && formData.email && formData.phone && disclaimerAccepted);

  const stepTitles = [
    "Select Appointment Details",
    "Choose Date & Time",
    "Your Information",
    "Payment",
  ];

  return (
    <div className="flex flex-col">
      <section className="hero-gradient py-12 lg:py-16">
        <div className="container">
          <div className="max-w-2xl mx-auto text-center">
            <h1 className="font-display text-3xl font-bold text-primary-foreground md:text-4xl mb-4">
              Book Your <span className="text-accent">Consultation</span>
            </h1>
            <p className="text-primary-foreground/80">Schedule your consultation and complete payment securely.</p>
          </div>
        </div>
      </section>

      <section className="py-12 lg:py-16">
        <div className="container max-w-2xl">
          {needsReview ? (
            <p role="alert">We could not verify your booking. Please contact the firm with your receipt before trying another payment.</p>
          ) : isSubmitting ? (
            <p role="status">Waiting for the server to confirm your booking…</p>
          ) : bookedAppointment ? (
            <Card className="border-success/30 bg-gradient-to-br from-success/[0.06] via-card to-accent/[0.03]">
              <CardContent className="p-8 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-success/15 text-success flex items-center justify-center shrink-0">
                    <CalendarCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-foreground">
                      Consultation Confirmed
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Reference #{bookedAppointment.reference_number || "Confirmed"}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border bg-background/80 p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Case Type</span>
                    <span className="font-medium">
                      {caseTypeLabels[formData.applicationType as keyof typeof caseTypeLabels] || formData.applicationType}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Date &amp; Time</span>
                    <span className="font-medium">
                      {new Date(formData.date).toLocaleDateString()} at {formData.time}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Format</span>
                    <span className="font-medium">
                      {consultationFormatLabels[formData.consultationType] || formData.consultationType}
                    </span>
                  </div>
                  {formData.uscisForm && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Selected Form</span>
                      <span className="font-mono font-medium">{formData.uscisForm}</span>
                    </div>
                  )}
                </div>

                {bookedAppointment.meeting_link && (
                  <div className="rounded-lg border border-accent/30 bg-accent/[0.08] p-4 space-y-3">
                    <div className="flex items-center gap-2 font-semibold text-foreground">
                      <Video className="h-4 w-4 text-accent" />
                      <span>Video Meeting Room Ready</span>
                    </div>
                    <p className="text-xs font-mono text-muted-foreground break-all">
                      {bookedAppointment.meeting_link}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {bookedAppointment.emailSent
                        ? `Meeting link sent via email to ${formData.email}.`
                        : `Your room is active below and also available via the Client Portal.`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="hero" size="sm" onClick={() => setVideoModalOpen(true)}>
                        <Video className="h-4 w-4 mr-1.5" />
                        Open Video Room
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(bookedAppointment.meeting_link);
                          toast({ title: "Meeting link copied" });
                        }}
                      >
                        <Copy className="h-3.5 w-3.5 mr-1.5" />
                        Copy Link
                      </Button>
                      <a href={bookedAppointment.meeting_link} target="_blank" rel="noopener noreferrer">
                        <Button type="button" variant="ghost" size="sm">
                          <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                          New Tab
                        </Button>
                      </a>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap justify-between gap-3 pt-2 border-t">
                  <Link to="/sign-in?tab=client">
                    <Button variant="outline">Access Client Portal</Button>
                  </Link>
                  <Link to="/">
                    <Button>Return Home</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Progress */}
              <div className="flex items-center justify-center mb-8 gap-1">
                {(isFreeConsultation ? [1, 2, 3] : [1, 2, 3, 4]).map((s, idx, arr) => (
                  <div key={s} className={`flex items-center gap-1 ${idx < arr.length - 1 ? "flex-1" : ""}`}>
                    <div
                      className={`h-10 w-10 rounded-full flex items-center justify-center font-semibold text-sm ${
                        step >= s ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {step > s ? <Check className="h-4 w-4" /> : s === 4 ? <CreditCard className="h-4 w-4" /> : s}
                    </div>
                    {idx < arr.length - 1 && <div className={`h-1 flex-1 ${step > s ? "bg-accent" : "bg-muted"}`} />}
                  </div>
                ))}
              </div>

              <Card
                className={
                  step === 1
                    ? "border-accent/25 bg-gradient-to-br from-accent/[0.05] via-card to-accent/[0.02]"
                    : step === 2
                    ? "border-highlight/25 bg-gradient-to-br from-highlight/[0.05] via-card to-highlight/[0.02]"
                    : step === 3
                    ? "border-info/25 bg-gradient-to-br from-info/[0.05] via-card to-info/[0.02]"
                    : "border-success/25 bg-gradient-to-br from-success/[0.06] via-card to-success/[0.02]"
                }
              >
                <CardHeader>
                  <CardTitle>{stepTitles[step - 1]}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {step === 1 && (
                    <>
                      <div className="space-y-2">
                        <Label>Appointment Type *</Label>
                        <Select value={formData.appointmentType} onValueChange={(v) => setFormData({...formData, appointmentType: v})}>
                          <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            {Object.entries(appointmentTypeLabels)
                              .filter(([k]) => k !== "FOLLOW_UP" || hasOpenMatter)
                              .map(([k, v]) => (
                                <SelectItem key={k} value={k}>{v}</SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Practice Area *</Label>
                        <Select
                          value={practiceArea}
                          onValueChange={(v) => {
                            setPracticeArea(v);
                            const opts = PRACTICE_BOOKING_OPTIONS[v]?.caseTypes || [];
                            setFormData({
                              ...formData,
                              applicationType: opts.length === 1 ? opts[0].value : "",
                              uscisForm: "",
                            });
                            setExtraAnswers({});
                          }}
                        >
                          <SelectTrigger><SelectValue placeholder="Select practice area" /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            {CANONICAL_PRACTICE_LIST.map((p) => (
                              <SelectItem key={p.key} value={p.key}>{p.name}</SelectItem>
                            ))}
                            <SelectItem value="not_sure">Not sure</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {practiceArea && (
                        <div className="space-y-2">
                          <Label>What do you need help with? *</Label>
                          <Select value={formData.applicationType} onValueChange={(v) => setFormData({...formData, applicationType: v, uscisForm: ""})}>
                            <SelectTrigger><SelectValue placeholder="Select option" /></SelectTrigger>
                            <SelectContent className="bg-popover">
                              {(PRACTICE_BOOKING_OPTIONS[practiceArea]?.caseTypes || []).map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label>Consultation Format</Label>
                        <Select value={formData.consultationType} onValueChange={(v) => setFormData({...formData, consultationType: v})}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent className="bg-popover">
                            {Object.entries(consultationFormatLabels).map(([k, label]) => (
                              <SelectItem key={k} value={k}>{label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {practiceArea === "immigration" ? (
                        <div className="space-y-2">
                          <Label>USCIS Form (Optional)</Label>
                          <Select value={formData.uscisForm} onValueChange={(v) => setFormData({...formData, uscisForm: v})}>
                            <SelectTrigger><SelectValue placeholder="Select form if known" /></SelectTrigger>
                            <SelectContent className="bg-popover">
                              {filteredForms.map((f: UscisFormSummary) => (
                                <SelectItem key={f.code} value={f.code}>{f.code} - {f.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : practiceArea ? (
                        <div className="space-y-3">
                          {(PRACTICE_BOOKING_OPTIONS[practiceArea]?.extraFields || []).map((ef) => (
                            <div key={ef.key} className="space-y-1.5">
                              <Label>{ef.label}</Label>
                              <Input
                                type={ef.type || "text"}
                                value={extraAnswers[ef.key] || ""}
                                onChange={(e) => setExtraAnswers((prev) => ({ ...prev, [ef.key]: e.target.value }))}
                                placeholder={ef.placeholder}
                              />
                            </div>
                          ))}
                          <div className="space-y-1.5">
                            <Label>Brief Description of Legal Matter (Optional)</Label>
                            <Input
                              value={formData.notes || ""}
                              onChange={(e) => setFormData({...formData, notes: e.target.value})}
                              placeholder={PRACTICE_BOOKING_OPTIONS[practiceArea]?.hint || "Briefly describe your legal matter..."}
                            />
                          </div>
                        </div>
                      ) : null}

                      {/* Fee Preview */}
                      {canProceedStep1 && (
                        <div className="bg-accent/[0.08] border border-accent/20 rounded-lg p-4 mt-4 space-y-2">
                          <h4 className="font-medium">Due Today</h4>
                          <div className="space-y-1 text-sm">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">
                                {appointmentTypeLabels[formData.appointmentType as keyof typeof appointmentTypeLabels] || "Consultation"}
                              </span>
                              <span>${fees.consultationFee}</span>
                            </div>
                            <div className="flex justify-between font-semibold border-t pt-1 mt-1">
                              <span>Total Due at Booking</span>
                              <span className="text-accent">${fees.total}</span>
                            </div>
                          </div>
                          {fees.estimatedFilingFee > 0 && (
                            <div className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">
                                Estimated post-engagement processing fee: ${fees.estimatedFilingFee}
                              </span>{" "}
                              — Not charged today. Billed only if you retain the firm. USCIS government filing fees are separate and not included unless stated.
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {step === 2 && (
                    <>
                      <div className="space-y-2">
                        <Label>Date *</Label>
                        <Input
                          type="date"
                          value={formData.date}
                          onChange={(e) => setFormData({...formData, date: e.target.value})}
                          min={new Date().toISOString().split('T')[0]}
                        />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label>Time *</Label>
                          <span className="text-xs text-muted-foreground">Time zone: {timeZoneName}</span>
                        </div>
                        {!formData.date ? (
                          <p className="text-xs text-muted-foreground py-3">Please pick a date first to view available time slots.</p>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {timeSlots.map((slot) => (
                              <Button
                                key={slot}
                                type="button"
                                variant={formData.time === slot ? "hero" : "outline"}
                                size="sm"
                                className="min-h-[40px]"
                                onClick={() => setFormData({...formData, time: slot})}
                              >
                                {slot}
                              </Button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {step === 3 && (
                    <>
                      <div className="space-y-2">
                        <Label>Full Name *</Label>
                        <Input
                          value={formData.name}
                          onChange={(e) => setFormData({...formData, name: e.target.value})}
                          placeholder="John Doe"
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Email *</Label>
                          <Input
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                            placeholder="john@example.com"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Phone *</Label>
                          <Input
                            type="tel"
                            value={formData.phone}
                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                            placeholder="(305) 555-0123"
                          />
                        </div>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Other Party&apos;s Name (Conflict Check)</Label>
                          <Input
                            value={otherPartyName}
                            onChange={(e) => setOtherPartyName(e.target.value)}
                            placeholder="Opposing party or company (if any)"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>State</Label>
                          <Input
                            value={clientState}
                            onChange={(e) => setClientState(e.target.value)}
                            placeholder="e.g. Washington"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Notes (Optional)</Label>
                        <Textarea
                          value={formData.notes}
                          onChange={(e) => setFormData({...formData, notes: e.target.value})}
                          placeholder="Any additional information..."
                          rows={3}
                        />
                      </div>
                      <div className="flex items-start gap-2.5 rounded-lg border p-3 bg-muted/40">
                        <Checkbox
                          id="booking-disclaimer"
                          checked={disclaimerAccepted}
                          onCheckedChange={(v) => setDisclaimerAccepted(Boolean(v))}
                        />
                        <label htmlFor="booking-disclaimer" className="text-xs leading-snug text-foreground cursor-pointer">
                          Booking does not make the firm my lawyer.
                        </label>
                      </div>
                      <p className="text-xs text-muted-foreground">{DISCLAIMERS.general}</p>
                    </>
                  )}

                  {step === 4 && (
                    <div className="space-y-4">
                      <div className="bg-success/[0.07] border border-success/20 rounded-lg p-4 space-y-2 text-sm">
                        <h4 className="font-medium text-base mb-3">Booking Summary</h4>
                        <div className="grid gap-2">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Type</span>
                            <span>{appointmentTypeLabels[formData.appointmentType as keyof typeof appointmentTypeLabels]}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Format</span>
                            <span>{consultationFormatLabels[formData.consultationType]}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Case</span>
                            <span>{caseTypeLabels[formData.applicationType as keyof typeof caseTypeLabels]}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Date &amp; Time</span>
                            <span>{new Date(formData.date).toLocaleDateString()} at {formData.time}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Name</span>
                            <span>{formData.name}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Email</span>
                            <span>{formData.email}</span>
                          </div>
                        </div>
                      </div>

                      {isFreeConsultation ? (
                        <div className="flex justify-between pt-2">
                          <Button variant="outline" onClick={() => setStep(3)} disabled={isSubmitting}>
                            <ArrowLeft className="mr-2 h-4 w-4" />Back
                          </Button>
                          <Button variant="hero" onClick={() => handleFinalSubmit()} disabled={isSubmitting}>
                            {isSubmitting ? "Confirming..." : "Confirm Free Consultation"}
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <Suspense fallback={<div className="py-8 text-center text-sm text-muted-foreground">Loading secure payment form...</div>}>
                          <PaymentForm
                            amount={fees.total}
                            description={`Consultation - ${caseTypeLabels[formData.applicationType as keyof typeof caseTypeLabels]}`}
                            customerEmail={formData.email}
                            customerName={formData.name}
                            breakdown={{
                              consultationFee: fees.consultationFee,
                              applicationFee: 0,
                              feeLabel:
                                appointmentTypeLabels[
                                  formData.appointmentType as keyof typeof appointmentTypeLabels
                                ] || "Consultation Fee",
                            }}
                            onStripeHostedCheckout={handleStripeHostedCheckout}
                            onSuccess={handlePaymentSuccess}
                            onError={handlePaymentError}
                            onCancel={() => setStep(3)}
                          />
                        </Suspense>
                      )}
                    </div>
                  )}

                  {step < 4 && (
                    <div className="flex justify-between pt-4">
                      {step > 1 ? (
                        <Button variant="outline" onClick={() => setStep(step - 1)}>
                          <ArrowLeft className="mr-2 h-4 w-4" />Back
                        </Button>
                      ) : <div />}
                      <Button
                        variant="hero"
                        onClick={() => (step === 3 && isFreeConsultation ? handleFinalSubmit() : setStep(step + 1))}
                        disabled={
                          (step === 1 && !canProceedStep1) ||
                          (step === 2 && !canProceedStep2) ||
                          (step === 3 && !canProceedStep3) ||
                          isSubmitting
                        }
                      >
                        {step === 3
                          ? isFreeConsultation
                            ? isSubmitting
                              ? "Confirming..."
                              : "Confirm Free Consultation"
                            : "Proceed to Payment"
                          : "Next"}
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </section>

      <VideoMeetingModal
        open={videoModalOpen}
        onOpenChange={setVideoModalOpen}
        meetingLink={bookedAppointment?.meeting_link}
        title="Video Consultation Room"
        subtitle={`${formData.name} • ${new Date(formData.date || Date.now()).toLocaleDateString()} ${formData.time}`}
        referenceNumber={bookedAppointment?.reference_number}
      />
    </div>
  );
};

export default BookingPage;
