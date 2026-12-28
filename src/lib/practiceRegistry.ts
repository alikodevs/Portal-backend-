import {
  Scale,
  Heart,
  Users,
  ShieldAlert,
  Building2,
  Home,
  FileSignature,
  Briefcase,
  type LucideIcon,
} from "lucide-react";

export type CanonicalPracticeKey =
  | "immigration"
  | "personal_injury"
  | "family"
  | "criminal"
  | "business"
  | "real_estate"
  | "estate_planning"
  | "employment";

export interface PracticeDefinition {
  key: CanonicalPracticeKey;
  name: string;
  casesTitle: string;
  color: string;
  icon: LucideIcon;
  defaultEnabled: boolean;
  aliases: string[];
  description: string;
}

export const CANONICAL_PRACTICES: Record<CanonicalPracticeKey, PracticeDefinition> = {
  immigration: {
    key: "immigration",
    name: "Immigration Law",
    casesTitle: "Immigration Matters",
    color: "#0EA5E9", // Sky
    icon: Scale,
    defaultEnabled: true,
    aliases: ["immigration", "immigration_law", "immigration-law"],
    description: "Family petitions, green cards, naturalization, asylum, and deportation defense.",
  },
  personal_injury: {
    key: "personal_injury",
    name: "Personal Injury",
    casesTitle: "Personal Injury Matters",
    color: "#F43F5E", // Rose
    icon: Heart,
    defaultEnabled: true,
    aliases: ["personal_injury", "injury", "personal-injury", "personalinjury"],
    description: "Auto accidents, premises liability, wrongful death, and medical malpractice.",
  },
  family: {
    key: "family",
    name: "Family Law",
    casesTitle: "Family Matters",
    color: "#8B5CF6", // Purple
    icon: Users,
    defaultEnabled: true,
    aliases: ["family", "family-law", "familylaw"],
    description: "Divorce, child custody, parenting plans, support, and adoptions.",
  },
  criminal: {
    key: "criminal",
    name: "Criminal Defense",
    casesTitle: "Criminal Defense Matters",
    color: "#64748B", // Slate
    icon: ShieldAlert,
    defaultEnabled: false,
    aliases: ["criminal", "criminal-defense"],
    description: "Misdemeanor, felony, DUI, domestic violence, and record vacations.",
  },
  business: {
    key: "business",
    name: "Business & Corporate",
    casesTitle: "Business Matters",
    color: "#4F46E5", // Indigo
    icon: Building2,
    defaultEnabled: false,
    aliases: ["business", "business_corporate", "business_law", "corporate"],
    description: "Entity formation, operating agreements, contract drafting, and M&A.",
  },
  real_estate: {
    key: "real_estate",
    name: "Real Estate",
    casesTitle: "Real Estate Matters",
    color: "#10B981", // Emerald
    icon: Home,
    defaultEnabled: false,
    aliases: ["real_estate", "realestate", "real-estate"],
    description: "Purchase & sale, commercial leases, landlord-tenant, and title disputes.",
  },
  estate_planning: {
    key: "estate_planning",
    name: "Estate Planning & Probate",
    casesTitle: "Estate & Probate Matters",
    color: "#F59E0B", // Amber
    icon: FileSignature,
    defaultEnabled: false,
    aliases: ["estate_planning", "estate", "estate-planning", "probate"],
    description: "Wills, trusts, powers of attorney, healthcare directives, and probate administration.",
  },
  employment: {
    key: "employment",
    name: "Employment Law",
    casesTitle: "Employment Matters",
    color: "#F97316", // Orange
    icon: Briefcase,
    defaultEnabled: false,
    aliases: ["employment", "employment_law", "employment-law", "labor"],
    description: "Discrimination, retaliation, wrongful termination, wage & hour, and severance.",
  },
};

export const CANONICAL_PRACTICE_LIST: PracticeDefinition[] = Object.values(CANONICAL_PRACTICES);

/**
 * Normalizes any legacy or alternative practice key to the canonical 8 keys.
 */
export function normalizePracticeKey(inputKey?: string | null): CanonicalPracticeKey {
  if (!inputKey) return "immigration";
  const cleaned = inputKey.trim().toLowerCase();

  for (const def of CANONICAL_PRACTICE_LIST) {
    if (def.key === cleaned || def.aliases.includes(cleaned)) {
      return def.key;
    }
  }

  if (cleaned.includes("injur") || cleaned.includes("accident")) return "personal_injury";
  if (cleaned.includes("famil") || cleaned.includes("divorce")) return "family";
  if (cleaned.includes("crimin")) return "criminal";
  if (cleaned.includes("corp") || cleaned.includes("busin")) return "business";
  if (cleaned.includes("estate_plan") || cleaned.includes("probat") || cleaned.includes("will") || cleaned.includes("trust")) return "estate_planning";
  if (cleaned.includes("real") || cleaned.includes("propert")) return "real_estate";
  if (cleaned.includes("employ") || cleaned.includes("labor") || cleaned.includes("sever")) return "employment";

  return "immigration";
}

export function isActiveMatter(m: { stage?: string | null; current_stage_key?: string | null; status?: string | null }): boolean {
  const stage = (m.stage || "").toUpperCase();
  const currentStage = (m.current_stage_key || "").toUpperCase();
  const status = (m.status || "").toUpperCase();
  return stage !== "CLOSED" && currentStage !== "CLOSED" && status !== "CLOSED";
}

export function matterBelongsToPractice(
  m: { practice_area?: string | null; practice_key?: string | null; case_type?: string | null },
  practiceKey: CanonicalPracticeKey
): boolean {
  const raw = (m.practice_key || m.practice_area || m.case_type || "").trim().toLowerCase();
  if (!raw || raw === "general_legal" || raw === "not_sure" || raw === "general") {
    return false;
  }
  return normalizePracticeKey(raw) === practiceKey;
}

/**
 * Deduplicates legacy duplicate matter types (e.g. "I-485 Adjustment of Status"
 * alongside "Adjustment of status (I-485 package)") by normalized name.
 */
export function deduplicateMatterTypes<T extends { name?: string | null }>(types: T[]): T[] {
  const seen = new Set<string>();
  return types.filter((t) => {
    const norm = (t.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const canonical = norm.includes("i485") && norm.includes("adjustment") ? "i485adjustment" : norm;
    if (seen.has(canonical)) return false;
    seen.add(canonical);
    return true;
  });
}

/**
 * Returns human-readable label without raw underscores.
 */
export function formatPracticeTitle(keyOrName?: string | null): string {
  if (!keyOrName) return "General Practice";
  const normalized = normalizePracticeKey(keyOrName);
  return CANONICAL_PRACTICES[normalized]?.name || keyOrName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Returns human-readable case header without raw underscores.
 */
export function formatPracticeCasesTitle(keyOrName?: string | null): string {
  if (!keyOrName) return "Matters";
  const normalized = normalizePracticeKey(keyOrName);
  return CANONICAL_PRACTICES[normalized]?.casesTitle || `${formatPracticeTitle(keyOrName)} Matters`;
}

/**
 * Returns canonical practice hex color.
 */
export function getPracticeColor(keyOrName?: string | null): string {
  const normalized = normalizePracticeKey(keyOrName);
  return CANONICAL_PRACTICES[normalized]?.color || "#0EA5E9";
}
