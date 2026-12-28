import { currentReferral, clearReferral } from "./referral";
/**
 * Demo requests, founding-pilot requests and waitlist sign-ups go to the
 * platform API, which stores them in the admin dashboard's Leads pipeline and
 * emails the sales team. These are Practice Portal's own sales leads, never a
 * law firm's client leads.
 */
import { PREVIEW } from "./api";
import { PLATFORM_API } from "./site";

export type LeadKind = "demo" | "pilot" | "waitlist" | "security_overview";

export type Lead = {
  kind: LeadKind;
  full_name?: string;
  firm_name?: string;
  email: string;
  phone?: string;
  firm_size?: string;
  practice_areas?: string[];
  message?: string;
  preferred_slot?: string;
  plan?: string;
  /** Honeypot: hidden from people, filled in by bots. */
  website?: string;
};

export type LeadResult = { ok: true; via: "api" | "email" } | { ok: false; error: string };

const LABEL: Record<LeadKind, string> = {
  demo: "Demo request", pilot: "Founding pilot request", waitlist: "Waitlist", security_overview: "Security overview request",
};

function mailto(lead: Lead, to: string): string {
  const lines = [
    `Name: ${lead.full_name ?? ""}`, `Firm: ${lead.firm_name ?? ""}`, `Email: ${lead.email}`, `Phone: ${lead.phone ?? ""}`,
    `Firm size: ${lead.firm_size ?? ""}`, `Practice areas: ${(lead.practice_areas ?? []).join(", ")}`,
    `Preferred time: ${lead.preferred_slot ?? ""}`, "", lead.message ?? "",
  ];
  return `mailto:${to}?subject=${encodeURIComponent(`${LABEL[lead.kind]}: ${lead.firm_name || lead.full_name || lead.email}`)}&body=${encodeURIComponent(lines.join("\n"))}`;
}

export async function submitLead(lead: Lead, fallbackEmail?: string): Promise<LeadResult> {
  if (PREVIEW) return { ok: false, error: "This is a preview of the website, so nothing was sent. On the live site this form books your demo." };
  try {
    const res = await fetch(`${PLATFORM_API}/public/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...lead, referral_code: currentReferral(), source_path: window.location.pathname }),
    });
    if (res.ok) { clearReferral(); return { ok: true, via: "api" }; }
    if (res.status === 400) {
      const d = (await res.json().catch(() => null)) as { error?: string } | null;
      return { ok: false, error: d?.error ?? "Some fields need attention." };
    }
    if (res.status === 429) return { ok: false, error: "Too many requests from this connection. Try again in a few minutes." };
  } catch { /* network problem: fall through */ }
  if (fallbackEmail) {
    window.location.href = mailto(lead, fallbackEmail);
    return { ok: true, via: "email" };
  }
  return { ok: false, error: "We couldn't send this right now. Try again in a minute." };
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
