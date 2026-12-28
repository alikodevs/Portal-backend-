/**
 * Website content types and the built-in fallback.
 *
 * Live content comes from the admin dashboard (GET /api/public/site, see
 * lib/site.tsx). site-defaults.json is the launch copy, generated from the API
 * (`npm run export:site-defaults` in apps/api), so the site renders correctly
 * even if the API can't be reached.
 */
import defaults from "./site-defaults.json";

export type Practice = {
  slug: string; name: string; icon: string; color: string; enabled: boolean;
  stages: string[]; cases: string[]; intake: string[]; docs: string[];
};
export type PlanCard = { code: string; name: string; who: string; monthly: number; yearly: number; features: string[]; highlight: boolean; soon: boolean };
export type QA = [string, string];
export type IconCard = { icon: string; title: string; text: string };
export type Hero = { title: string; lede: string };

export type SiteContent = {
  site: {
    name: string; city: string; domain: string; contactEmail: string; footerBlurb: string;
    announcement: { enabled: boolean; text: string; link: string };
    founding: { enabled: boolean; line: string };
  };
  home: {
    heroTitle: string; heroLede: string; firmTitle: string; firmItems: string[]; clientTitle: string; clientItems: string[];
    pricingTitle: string; pricingLede: string; closingTitle: string;
  };
  pages: {
    product: Hero; practices: Hero; clientPortal: Hero; pricing: Hero; security: Hero; about: Hero;
    aboutValues: { title: string; text: string }[]; aboutStory: string;
  };
  practiceAreas: Practice[];
  flow: { title: string; text: string }[];
  setup: { when: string; title: string; text: string }[];
  compare: { group: string; rows: [string, string, string, string][] }[];
  addons: IconCard[];
  security: IconCard[];
  faqs: { pricing: QA[]; client: QA[]; security: QA[] };
  legal: { terms: { updated: string; sections: { h: string; p: string }[] }; privacy: { updated: string; sections: { h: string; p: string }[] } };
  plans: PlanCard[];
  founding: { enabled: boolean; places: number; remaining: number; line: string };
  generatedAt: string | null;
};

export const DEFAULT_SITE = defaults as unknown as SiteContent;

/** Sample matters shown on practice boards (illustrative data, not real clients). Not editable: it's product imagery. */
export const SAMPLE_BOARD: Record<string, { name: string; type: string; due: string; initials: string; stage: number }[]> = {
  immigration: [
    { name: "Daniel Haile", type: "Family petition · I-130", due: "Dec 4", initials: "DH", stage: 0 },
    { name: "Marta Tesfaye", type: "Adjustment · I-485", due: "Dec 9", initials: "MT", stage: 1 },
    { name: "Luis Ortega", type: "Work permit · I-765", due: "Dec 11", initials: "LO", stage: 1 },
    { name: "Amina Yusuf", type: "Naturalization · N-400", due: "Receipt in", initials: "AY", stage: 2 },
    { name: "Chen Wei", type: "Family petition · I-130", due: "Receipt in", initials: "CW", stage: 2 },
    { name: "Rahel Bekele", type: "Adjustment · I-485", due: "Jan 14", initials: "RB", stage: 4 },
    { name: "Omar Farah", type: "Naturalization · N-400", due: "Approved", initials: "OF", stage: 5 },
  ],
  "personal-injury": [
    { name: "Grace Kim", type: "Auto collision", due: "Dec 12", initials: "GK", stage: 2 },
    { name: "Peter Lund", type: "Slip and fall", due: "Dec 3", initials: "PL", stage: 0 },
    { name: "Ana Silva", type: "Auto collision", due: "In treatment", initials: "AS", stage: 1 },
    { name: "Mo Ahmed", type: "Dog bite", due: "Offer in", initials: "MA", stage: 3 },
    { name: "J. Carter", type: "Workplace injury", due: "Signed", initials: "JC", stage: 4 },
  ],
};

/** The sync animation on the homepage. Product imagery, not editable. */
export const SYNC_EVENTS = [
  { side: "client", icon: "calendar-check", title: "Consultation booked and paid", dir: "Client to firm" },
  { side: "client", icon: "clipboard-list", title: "Intake answers received", dir: "Client to firm" },
  { side: "firm", icon: "file-signature", title: "Fee agreement sent", dir: "Firm to client" },
  { side: "client", icon: "pen-line", title: "Agreement signed", dir: "Client to firm" },
  { side: "firm", icon: "upload", title: "Birth certificate requested", dir: "Firm to client" },
  { side: "firm", icon: "route", title: "Status: forms prepared", dir: "Firm to client" },
] as const;
