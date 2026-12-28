import { MatterStage } from "@/lib/types";
import { normalizePracticeKey, type CanonicalPracticeKey } from "@/lib/practiceRegistry";

export interface StageDef {
  key: string;
  label: string;
  /** Tailwind color class fragment for the header dot */
  color: string;
  /** Colored top border for the column */
  topBorder: string;
  /** Colored left border accent for cards in this column */
  cardLeftBorder: string;
  /** Background & text color for the count pill in the header (light & dark compatible) */
  pillColor: string;
}

// 1. IMMIGRATION (12 stages)
export const IMMIGRATION_STAGES: StageDef[] = [
  {
    key: "intake_eligibility",
    label: "Intake",
    color: "bg-sky-500",
    topBorder: "border-t-2 border-t-sky-500",
    cardLeftBorder: "border-l-[3.5px] border-l-sky-500",
    pillColor: "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30",
  },
  {
    key: "retained",
    label: "Retained",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "evidence_collection",
    label: "Evidence",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "forms_prep",
    label: "Forms",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "attorney_review",
    label: "Review",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "filed_receipt",
    label: "Filed",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "biometrics",
    label: "Biometrics",
    color: "bg-cyan-500",
    topBorder: "border-t-2 border-t-cyan-500",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-500",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/30",
  },
  {
    key: "rfe_noid",
    label: "RFE / NOID",
    color: "bg-rose-500",
    topBorder: "border-t-2 border-t-rose-500",
    cardLeftBorder: "border-l-[3.5px] border-l-rose-500",
    pillColor: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30",
  },
  {
    key: "interview",
    label: "Interview",
    color: "bg-violet-500",
    topBorder: "border-t-2 border-t-violet-500",
    cardLeftBorder: "border-l-[3.5px] border-l-violet-500",
    pillColor: "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-500/20 dark:text-violet-300 dark:border-violet-500/30",
  },
  {
    key: "decision",
    label: "Decision",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "post_decision",
    label: "Post-Decision",
    color: "bg-fuchsia-500",
    topBorder: "border-t-2 border-t-fuchsia-500",
    cardLeftBorder: "border-l-[3.5px] border-l-fuchsia-500",
    pillColor: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/20 dark:text-fuchsia-300 dark:border-fuchsia-500/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 2. PERSONAL INJURY (11 stages)
export const INJURY_STAGES: StageDef[] = [
  {
    key: "intake_sol",
    label: "Intake",
    color: "bg-rose-500",
    topBorder: "border-t-2 border-t-rose-500",
    cardLeftBorder: "border-l-[3.5px] border-l-rose-500",
    pillColor: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30",
  },
  {
    key: "signed",
    label: "Signed",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "investigation",
    label: "Investigation",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "treatment",
    label: "Treatment",
    color: "bg-blue-500",
    topBorder: "border-t-2 border-t-blue-500",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-500",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30",
  },
  {
    key: "records_bills",
    label: "Records",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "demand_sent",
    label: "Demand",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "negotiation",
    label: "Negotiation",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "litigation",
    label: "Litigation",
    color: "bg-orange-500",
    topBorder: "border-t-2 border-t-orange-500",
    cardLeftBorder: "border-l-[3.5px] border-l-orange-500",
    pillColor: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30",
  },
  {
    key: "settlement",
    label: "Settlement",
    color: "bg-emerald-600",
    topBorder: "border-t-2 border-t-emerald-600",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-600",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-600/20 dark:text-emerald-300 dark:border-emerald-600/30",
  },
  {
    key: "liens_resolved",
    label: "Liens",
    color: "bg-cyan-500",
    topBorder: "border-t-2 border-t-cyan-500",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-500",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 3. FAMILY LAW (11 stages)
export const FAMILY_STAGES: StageDef[] = [
  {
    key: "intake",
    label: "Intake",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "retained",
    label: "Retained",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "petition_drafted",
    label: "Petition",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "filed_served",
    label: "Filed",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "temporary_orders",
    label: "Temp Orders",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "financial_disclosure",
    label: "Disclosures",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "mediation",
    label: "Mediation",
    color: "bg-fuchsia-500",
    topBorder: "border-t-2 border-t-fuchsia-500",
    cardLeftBorder: "border-l-[3.5px] border-l-fuchsia-500",
    pillColor: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/20 dark:text-fuchsia-300 dark:border-fuchsia-500/30",
  },
  {
    key: "trial_prep",
    label: "Trial Prep",
    color: "bg-orange-500",
    topBorder: "border-t-2 border-t-orange-500",
    cardLeftBorder: "border-l-[3.5px] border-l-orange-500",
    pillColor: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30",
  },
  {
    key: "final_orders",
    label: "Final Orders",
    color: "bg-cyan-600",
    topBorder: "border-t-2 border-t-cyan-600",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-600",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-600/20 dark:text-cyan-300 dark:border-cyan-600/30",
  },
  {
    key: "post_decree",
    label: "Post-Decree",
    color: "bg-rose-500",
    topBorder: "border-t-2 border-t-rose-500",
    cardLeftBorder: "border-l-[3.5px] border-l-rose-500",
    pillColor: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 4. CRIMINAL DEFENSE (11 stages)
export const CRIMINAL_STAGES: StageDef[] = [
  {
    key: "intake_conflict",
    label: "Intake",
    color: "bg-slate-500",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-500/20 dark:text-slate-300 dark:border-slate-500/30",
  },
  {
    key: "retained",
    label: "Retained",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "arraignment",
    label: "Arraignment",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "discovery_investigation",
    label: "Discovery",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "pretrial_motions",
    label: "Pretrial",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "plea_negotiations",
    label: "Plea",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "trial_readiness",
    label: "Readiness",
    color: "bg-orange-500",
    topBorder: "border-t-2 border-t-orange-500",
    cardLeftBorder: "border-l-[3.5px] border-l-orange-500",
    pillColor: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30",
  },
  {
    key: "trial",
    label: "Trial",
    color: "bg-rose-600",
    topBorder: "border-t-2 border-t-rose-600",
    cardLeftBorder: "border-l-[3.5px] border-l-rose-600",
    pillColor: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-600/20 dark:text-rose-300 dark:border-rose-600/30",
  },
  {
    key: "sentencing",
    label: "Sentencing",
    color: "bg-cyan-600",
    topBorder: "border-t-2 border-t-cyan-600",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-600",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-600/20 dark:text-cyan-300 dark:border-cyan-600/30",
  },
  {
    key: "post_conviction",
    label: "Post-Conviction",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 5. BUSINESS & CORPORATE (10 stages)
export const BUSINESS_STAGES: StageDef[] = [
  {
    key: "intake",
    label: "Intake",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "engaged",
    label: "Engaged",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "info_gathering",
    label: "Info",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "drafting",
    label: "Drafting",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "client_review",
    label: "Review",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "negotiation_redlines",
    label: "Negotiation",
    color: "bg-orange-500",
    topBorder: "border-t-2 border-t-orange-500",
    cardLeftBorder: "border-l-[3.5px] border-l-orange-500",
    pillColor: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30",
  },
  {
    key: "execution",
    label: "Execution",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "filing_closing",
    label: "Closing",
    color: "bg-cyan-600",
    topBorder: "border-t-2 border-t-cyan-600",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-600",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-600/20 dark:text-cyan-300 dark:border-cyan-600/30",
  },
  {
    key: "ongoing_compliance",
    label: "Compliance",
    color: "bg-fuchsia-500",
    topBorder: "border-t-2 border-t-fuchsia-500",
    cardLeftBorder: "border-l-[3.5px] border-l-fuchsia-500",
    pillColor: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/20 dark:text-fuchsia-300 dark:border-fuchsia-500/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 6. REAL ESTATE (9 stages)
export const REAL_ESTATE_STAGES: StageDef[] = [
  {
    key: "intake",
    label: "Intake",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "engaged",
    label: "Engaged",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "contract_review",
    label: "Contract",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "due_diligence",
    label: "Diligence",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "contingencies",
    label: "Contingencies",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "financing_escrow",
    label: "Financing",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "closing",
    label: "Closing",
    color: "bg-emerald-600",
    topBorder: "border-t-2 border-t-emerald-600",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-600",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-600/20 dark:text-emerald-300 dark:border-emerald-600/30",
  },
  {
    key: "recording_post_closing",
    label: "Recording",
    color: "bg-cyan-600",
    topBorder: "border-t-2 border-t-cyan-600",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-600",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-600/20 dark:text-cyan-300 dark:border-cyan-600/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 7. ESTATE PLANNING & PROBATE (9 stages)
export const ESTATE_PLANNING_STAGES: StageDef[] = [
  {
    key: "intake_questionnaire",
    label: "Intake",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "engaged",
    label: "Engaged",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "design_meeting",
    label: "Design",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "drafting",
    label: "Drafting",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "client_review",
    label: "Review",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "signing_ceremony",
    label: "Signing",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "funding",
    label: "Funding",
    color: "bg-orange-500",
    topBorder: "border-t-2 border-t-orange-500",
    cardLeftBorder: "border-l-[3.5px] border-l-orange-500",
    pillColor: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30",
  },
  {
    key: "delivered_stored",
    label: "Delivered",
    color: "bg-cyan-600",
    topBorder: "border-t-2 border-t-cyan-600",
    cardLeftBorder: "border-l-[3.5px] border-l-cyan-600",
    pillColor: "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-600/20 dark:text-cyan-300 dark:border-cyan-600/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

// 8. EMPLOYMENT LAW (9 stages)
export const EMPLOYMENT_STAGES: StageDef[] = [
  {
    key: "intake_deadline",
    label: "Intake",
    color: "bg-orange-500",
    topBorder: "border-t-2 border-t-orange-500",
    cardLeftBorder: "border-l-[3.5px] border-l-orange-500",
    pillColor: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/30",
  },
  {
    key: "engaged",
    label: "Engaged",
    color: "bg-emerald-500",
    topBorder: "border-t-2 border-t-emerald-500",
    cardLeftBorder: "border-l-[3.5px] border-l-emerald-500",
    pillColor: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  {
    key: "evidence_gathering",
    label: "Evidence",
    color: "bg-amber-500",
    topBorder: "border-t-2 border-t-amber-500",
    cardLeftBorder: "border-l-[3.5px] border-l-amber-500",
    pillColor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  {
    key: "agency_charge",
    label: "Agency Charge",
    color: "bg-blue-600",
    topBorder: "border-t-2 border-t-blue-600",
    cardLeftBorder: "border-l-[3.5px] border-l-blue-600",
    pillColor: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-600/20 dark:text-blue-300 dark:border-blue-600/30",
  },
  {
    key: "agency_process",
    label: "Agency",
    color: "bg-indigo-500",
    topBorder: "border-t-2 border-t-indigo-500",
    cardLeftBorder: "border-l-[3.5px] border-l-indigo-500",
    pillColor: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  {
    key: "right_to_sue",
    label: "Right-to-Sue",
    color: "bg-purple-500",
    topBorder: "border-t-2 border-t-purple-500",
    cardLeftBorder: "border-l-[3.5px] border-l-purple-500",
    pillColor: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  {
    key: "litigation",
    label: "Litigation",
    color: "bg-rose-600",
    topBorder: "border-t-2 border-t-rose-600",
    cardLeftBorder: "border-l-[3.5px] border-l-rose-600",
    pillColor: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-600/20 dark:text-rose-300 dark:border-rose-600/30",
  },
  {
    key: "settlement",
    label: "Settlement",
    color: "bg-teal-500",
    topBorder: "border-t-2 border-t-teal-500",
    cardLeftBorder: "border-l-[3.5px] border-l-teal-500",
    pillColor: "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-500/20 dark:text-teal-300 dark:border-teal-500/30",
  },
  {
    key: "closed",
    label: "Closed",
    color: "bg-slate-400",
    topBorder: "border-t-2 border-t-slate-500",
    cardLeftBorder: "border-l-[3.5px] border-l-slate-500",
    pillColor: "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30",
  },
];

export const CANONICAL_PRACTICE_STAGES: Record<CanonicalPracticeKey, StageDef[]> = {
  immigration: IMMIGRATION_STAGES,
  personal_injury: INJURY_STAGES,
  family: FAMILY_STAGES,
  criminal: CRIMINAL_STAGES,
  business: BUSINESS_STAGES,
  real_estate: REAL_ESTATE_STAGES,
  estate_planning: ESTATE_PLANNING_STAGES,
  employment: EMPLOYMENT_STAGES,
};

export function cleanStageLabel(label: string): string {
  if (!label) return "";
  return label
    .replace(/^Intake\s*(&|\/|\band\b)\s*(Eligibility|SOL Check|Conflict Check|Deadline Check|Questionnaire|Arraignment).*$/i, "Intake")
    .replace(/^Evidence\s*(Collection|Gathering).*$/i, "Evidence")
    .replace(/^Forms\s*(Preparation|& Declarations).*$/i, "Forms")
    .replace(/^Attorney\s*Review.*$/i, "Review")
    .replace(/^Client\s*Review.*$/i, "Review")
    .replace(/^Contract\s*Review.*$/i, "Contract")
    .replace(/^Due\s*Diligence.*$/i, "Diligence")
    .replace(/^Filed\s*[—–-]\s*Receipt.*$/i, "Filed")
    .replace(/^Filed\s*&\s*Served.*$/i, "Filed")
    .replace(/^RFE\s*\/\s*NOID\s*Response.*$/i, "RFE / NOID")
    .replace(/^Investigation\s*&\s*Liability.*$/i, "Investigation")
    .replace(/^Records\s*&\s*Bills.*$/i, "Records")
    .replace(/^Demand\s*Sent.*$/i, "Demand")
    .replace(/^Liens\s*(Resolved|& Subrogation).*$/i, "Liens")
    .replace(/^Disbursed\s*&\s*Closed.*$/i, "Closed")
    .replace(/^Periodic\s*Review.*$/i, "Closed")
    .replace(/^Petition\s*Drafted.*$/i, "Petition")
    .replace(/^Response\s*\/\s*Temporary\s*Orders.*$/i, "Temp Orders")
    .replace(/^Temporary\s*Orders.*$/i, "Temp Orders")
    .replace(/^Financial\s*Disclosure\s*&\s*Discovery.*$/i, "Disclosures")
    .replace(/^Mediation\s*\/\s*Settlement.*$/i, "Mediation")
    .replace(/^Trial\s*Preparation.*$/i, "Trial Prep")
    .replace(/^Discovery\s*&\s*Investigation.*$/i, "Discovery")
    .replace(/^Discovery\s*&\s*Motions.*$/i, "Discovery")
    .replace(/^Pretrial\s*(Motions|Readiness).*$/i, "Pretrial")
    .replace(/^Plea\s*Negotiations?.*$/i, "Plea")
    .replace(/^Trial\s*Readiness.*$/i, "Readiness")
    .replace(/^Information\s*Gathering.*$/i, "Info")
    .replace(/^Negotiation\s*\/\s*Redlines.*$/i, "Negotiation")
    .replace(/^Filing\s*&\s*Closing\s*Deliverables.*$/i, "Closing")
    .replace(/^Ongoing\s*Compliance.*$/i, "Compliance")
    .replace(/^Financing\s*&\s*Escrow.*$/i, "Financing")
    .replace(/^Recording\s*&\s*Post-Closing.*$/i, "Recording")
    .replace(/^Design\s*Meeting.*$/i, "Design")
    .replace(/^Signing\s*Ceremony.*$/i, "Signing")
    .replace(/^Delivered\s*&\s*Stored.*$/i, "Delivered")
    .replace(/^Agency\s*Charge\s*(or|\/)\s*Demand.*$/i, "Agency Charge")
    .replace(/^Right-to-Sue\s*(\/|\band\b)\s*Negotiation.*$/i, "Right-to-Sue")
    .trim();
}

/**
 * Returns the exact stages for any practice key (canonical or alias), with support
 * for user-configured custom stages from the database.
 */
export function getStagesForPractice(practiceKey?: string | null, customDbStages?: any[]): StageDef[] {
  if (Array.isArray(customDbStages) && customDbStages.length > 0) {
    return customDbStages.map((s, idx) => ({
      key: s.key || s.id || `stage-${idx}`,
      label: cleanStageLabel(s.name || s.label || s.key),
      color: s.color || "bg-sky-500",
      topBorder: s.topBorder || `border-t-2 border-t-sky-500`,
      cardLeftBorder: s.cardLeftBorder || `border-l-[3.5px] border-l-sky-500`,
      pillColor: s.pillColor || "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/30",
    }));
  }

  const canonicalKey = normalizePracticeKey(practiceKey);
  if (canonicalKey && CANONICAL_PRACTICE_STAGES[canonicalKey]) {
    return CANONICAL_PRACTICE_STAGES[canonicalKey].map((s) => ({
      ...s,
      label: cleanStageLabel(s.label),
    }));
  }

  // Default to immigration if completely unknown
  return IMMIGRATION_STAGES.map((s) => ({
    ...s,
    label: cleanStageLabel(s.label),
  }));
}

const LEGACY_STAGE_PROGRESS_FALLBACKS: Record<string, string[]> = {
  intake: ["intake", "intakesol", "intakeeligibility", "intakeconflict", "intakedeadline", "intakequestionnaire"],
  consultdone: ["intake", "intakesol", "retained", "signed", "engaged"],
  retained: ["retained", "signed", "engaged"],
  docspending: ["evidencecollection", "recordsbills", "infogathering", "evidencegathering", "discoveryinvestigation", "financialdisclosure"],
  docscomplete: ["formsprep", "recordsbills", "drafting"],
  prep: ["formsprep", "demandsent", "drafting", "petitiondrafted", "pretrialmotions"],
  review: ["attorneyreview", "negotiation", "clientreview", "negotiationredlines", "pleanegotiations"],
  filed: ["filedreceipt", "litigation", "filedserved", "filingclosing", "trial"],
  decision: ["decision", "settlement", "finalorders", "execution", "sentencing"],
  closed: ["closed", "disbursedclosed", "periodicreview"],
};

/**
 * Resolves which stage column index a matter belongs to within `stages`,
 * supporting exact key/label matches and legacy stage fallbacks.
 */
export function resolveStageColumnIndex(
  stages: StageDef[],
  stage?: string | null,
  currentStageKey?: string | null
): number {
  if (!stages.length) return 0;
  const norm = (val?: string | null) => (val ?? "").toLowerCase().replace(/[\s-_]+/g, "");
  const ms = norm(stage);
  const mcur = norm(currentStageKey);

  const exactIdx = stages.findIndex((s) => {
    const sk = norm(s.key);
    const sl = norm(s.label);
    return ms === sk || mcur === sk || ms === sl || mcur === sl;
  });
  if (exactIdx >= 0) return exactIdx;

  const aliases = LEGACY_STAGE_PROGRESS_FALLBACKS[mcur] || LEGACY_STAGE_PROGRESS_FALLBACKS[ms] || [];
  if (aliases.length > 0) {
    const aliasIdx = stages.findIndex((s) => {
      const sk = norm(s.key);
      const sl = norm(s.label);
      return aliases.includes(sk) || aliases.includes(sl);
    });
    if (aliasIdx >= 0) return aliasIdx;
  }

  return 0;
}

/**
 * Computes consistent completion percentage (0-100) from a matter's stage
 * within its practice area's stage list.
 */
export function getStageProgress(
  practiceKey?: string | null,
  stage?: string | null,
  currentStageKey?: string | null
): number {
  const norm = (val?: string | null) => (val ?? "").toLowerCase().replace(/[\s-_]+/g, "");
  const ms = norm(stage);
  const mcur = norm(currentStageKey);

  if (ms === "closed" || mcur === "closed") return 100;

  const stages = getStagesForPractice(practiceKey);
  if (!stages.length) return 0;

  let idx = stages.findIndex((s) => {
    const sk = norm(s.key);
    const sl = norm(s.label);
    return ms === sk || mcur === sk || ms === sl || mcur === sl;
  });

  if (idx < 0) {
    const aliases = LEGACY_STAGE_PROGRESS_FALLBACKS[mcur] || LEGACY_STAGE_PROGRESS_FALLBACKS[ms] || [];
    if (aliases.length > 0) {
      idx = stages.findIndex((s) => {
        const sk = norm(s.key);
        const sl = norm(s.label);
        return aliases.includes(sk) || aliases.includes(sl);
      });
    }
  }

  if (idx < 0) idx = 0;
  return Math.round(((idx + 1) / stages.length) * 100);
}
