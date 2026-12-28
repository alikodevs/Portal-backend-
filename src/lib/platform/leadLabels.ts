import type { LeadStage } from "./types";

export const STAGES: { key: LeadStage; label: string }[] = [
  { key: "NEW", label: "New" }, { key: "CONTACTED", label: "Contacted" }, { key: "DEMO_SCHEDULED", label: "Demo booked" },
  { key: "PILOT", label: "Pilot" }, { key: "WON", label: "Won" }, { key: "LOST", label: "Lost" },
];
export const KIND_LABEL: Record<string, string> = {
  DEMO: "Demo", PILOT: "Founding pilot", WAITLIST: "Growth waitlist", SECURITY_OVERVIEW: "Security overview", CONTACT: "Contact",
};
