import { useNavigate } from "react-router-dom";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { User, MoreHorizontal, Calendar, ArrowRightCircle, ExternalLink } from "lucide-react";
import { format } from "date-fns";
import { MatterStage } from "@/lib/types";
import { StageDef, getStageProgress } from "@/lib/workflowStages";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface BoardMatter {
  id: string;
  title: string;
  case_type: string;
  stage: string | null;
  updated_at: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  clients?: any;
  assignedNames?: string[];
  filing_number?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata?: Record<string, any> | null;
  practice_key?: string | null;
}

interface Props {
  matter: BoardMatter;
  stageDef?: StageDef;
  allStages?: StageDef[];
  onMoveStage?: (newStage: string) => void;
}

export function minimizeMatterTitle(title: string): string {
  if (!title) return "";
  return title
    .replace(/\s*&\s*Kebede/i, "")
    .replace(/\s*[–—\-]\s*Domestic Violence Protection Order/i, " – DV Order")
    .replace(/\s*[–—\-]\s*Legal Separation \(Agreed\)/i, " – Separation")
    .replace(/\s*[–—\-]\s*Legal Separation/i, " – Separation")
    .replace(/\s*[–—\-]\s*Dissolution with Children/i, " – Dissolution")
    .replace(/\s*[–—\-]\s*Dissolution of Marriage & Custody/i, " – Dissolution")
    .replace(/\s*[–—\-]\s*Dissolution of Marriage/i, " – Dissolution")
    .replace(/\s*[–—\-]\s*Child Support Modification/i, " – Support Mod")
    .replace(/\s*[–—\-]\s*Custody & Parenting Plan Dispute/i, " – Custody")
    .replace(/\s*[–—\-]\s*Stepparent Adoption Petition/i, " – Adoption")
    .replace(/\s*[–—\-]\s*Parenting Plan \/ Custody Modification/i, " – Custody Mod")
    .replace(/\s*[–—\-]\s*DUI \/ Physical Control/i, " – DUI")
    .replace(/\s*[–—\-]\s*Domestic Violence Allegation/i, " – DV Charge")
    .replace(/\s*[–—\-]\s*Superior Court Felony Class B/i, " – Felony Class B")
    .replace(/\s*[–—\-]\s*Vacation of Record & Firearm Rights/i, " – Record Vacation")
    .replace(/\s*[–—\-]\s*Commercial Truck Highway Collision/i, " – Truck Accident")
    .replace(/\s*[–—\-]\s*Pedestrian & Bicycle Injury/i, " – Pedestrian Injury")
    .replace(/\s*[–—\-]\s*Premises Liability \(Slip & Fall\)/i, " – Slip & Fall")
    .replace(/\s*[–—\-]\s*Commercial Lease Review & Negotiation/i, " – Lease Review")
    .replace(/\s*[–—\-]\s*Operating Agreement & Founder Equity/i, " – Operating Agmt")
    .replace(/\s*[–—\-]\s*Operating Agreement \/ Bylaws/i, " – Operating Agmt")
    .replace(/\s*[–—\-]\s*Entity Formation \(LLC \/ Corporation\)/i, " – Formation")
    .replace(/\s*[–—\-]\s*Corporate Governance & Annual Compliance/i, " – Governance")
    .replace(/\s*[–—\-]\s*Residential Purchase & Sale Agreement/i, " – Purchase & Sale")
    .replace(/\s*[–—\-]\s*Commercial Lease Dispute & Unlawful Detainer/i, " – Lease Dispute")
    .replace(/\s*[–—\-]\s*Quiet Title Action & Boundary Dispute/i, " – Quiet Title")
    .replace(/\s*[–—\-]\s*Comprehensive Revocable Living Trust/i, " – Living Trust")
    .replace(/\s*[–—\-]\s*Probate Administration & Estate Settlement/i, " – Probate Admin")
    .replace(/\s*[–—\-]\s*Severance Agreement Review & Negotiation/i, " – Severance Review")
    .replace(/\s*[–—\-]\s*Workplace Discrimination & Retaliation/i, " – Discrimination")
    .replace(/\s*[–—\-]\s*Adjustment of Status \(I-485 Package\)/i, " – I-485 AOS")
    .replace(/\s*[–—\-]\s*Consular Processing \(I-130 → NVC → Interview\)/i, " – Consular Proc.")
    .replace(/\s*[–—\-]\s*Removal of Conditions \(I-751\)/i, " – I-751 Removal")
    .replace(/\s*[–—\-]\s*Work Permit \(I-765\) & Travel Document \(I-131\)/i, " – I-765/131")
    .replace(/\s*[–—\-]\s*TPS \/ DACA Renewals/i, " – TPS/DACA")
    .replace(/\s*[–—\-]\s*Removal Defense \(Immigration Court\)/i, " – Removal Defense")
    .trim();
}

export function MatterCard({ matter, stageDef, allStages, onMoveStage }: Props) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: matter.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
  };

  const tLower = matter.title.toLowerCase();

  // Check if Family Law
  const isFamily =
    matter.case_type === "DIVORCE" ||
    matter.case_type === "CHILD_CUSTODY" ||
    matter.case_type === "CHILD_SUPPORT" ||
    matter.case_type === "ADOPTION" ||
    matter.case_type === "FAMILY_LAW" ||
    tLower.includes("divorce") ||
    tLower.includes("custody") ||
    tLower.includes("child support") ||
    tLower.includes("adoption") ||
    tLower.includes("dissolution");

  let familyTag: { label: string; bg: string; text: string; border: string } | null = null;
  if (isFamily) {
    if (tLower.includes("divorce") || matter.case_type === "DIVORCE") {
      familyTag = {
        label: "Divorce",
        bg: "bg-pink-50 dark:bg-[#ec4899]/20",
        text: "text-pink-700 dark:text-[#f472b6]",
        border: "border-pink-200 dark:border-[#ec4899]/40",
      };
    } else if (tLower.includes("custody") || matter.case_type === "CHILD_CUSTODY") {
      familyTag = {
        label: "Custody",
        bg: "bg-purple-50 dark:bg-[#a855f7]/20",
        text: "text-purple-700 dark:text-[#c084fc]",
        border: "border-purple-200 dark:border-[#a855f7]/40",
      };
    } else if (tLower.includes("support") || matter.case_type === "CHILD_SUPPORT") {
      familyTag = {
        label: "Support",
        bg: "bg-fuchsia-50 dark:bg-[#d946ef]/20",
        text: "text-fuchsia-700 dark:text-[#e879f9]",
        border: "border-fuchsia-200 dark:border-[#d946ef]/40",
      };
    } else {
      familyTag = {
        label: "Family",
        bg: "bg-pink-50 dark:bg-[#ec4899]/20",
        text: "text-pink-700 dark:text-[#f472b6]",
        border: "border-pink-200 dark:border-[#ec4899]/40",
      };
    }
  }

  // Form codes ONLY for Immigration
  const formCodeMatch =
    matter.title.match(/I-\d+|N-\d+/i) ||
    (matter.case_type && matter.case_type.match(/I-\d+|N-\d+/i));
  const formCode = isFamily
    ? null
    : formCodeMatch
    ? formCodeMatch[0].toUpperCase()
    : tLower.includes("green card")
    ? "I-485"
    : tLower.includes("i-130") || (tLower.includes("sibling") && tLower.includes("petition"))
    ? "I-130"
    : tLower.includes("naturalization")
    ? "N-400"
    : tLower.includes("work permit") || tLower.includes("ead")
    ? "I-765"
    : tLower.includes("asylum")
    ? "I-589"
    : tLower.includes("travel")
    ? "I-131"
    : matter.case_type === "GREEN_CARD"
    ? "I-485"
    : matter.case_type === "FAMILY_PETITION"
    ? "I-130"
    : matter.case_type === "CITIZENSHIP"
    ? "N-400"
    : matter.case_type === "ASYLUM"
    ? "I-589"
    : matter.case_type === "TPS"
    ? "I-821"
    : null;

  // Injury sub-types & priorities
  const isInjury =
    matter.case_type === "PERSONAL_INJURY" ||
    tLower.includes("transit") ||
    tLower.includes("accident") ||
    tLower.includes("surgical") ||
    tLower.includes("slip") ||
    tLower.includes("workplace") ||
    tLower.includes("injury");

  let injuryTag: { label: string; bg: string; text: string; border: string } | null = null;
  if (isInjury) {
    if (tLower.includes("transit") || tLower.includes("car") || tLower.includes("auto")) {
      injuryTag = {
        label: "Auto",
        bg: "bg-rose-50 dark:bg-[#e11d48]/20",
        text: "text-rose-700 dark:text-[#fb7185]",
        border: "border-rose-200 dark:border-[#e11d48]/40",
      };
    } else if (tLower.includes("surgical") || tLower.includes("medical") || tLower.includes("doctor")) {
      injuryTag = {
        label: "Medical",
        bg: "bg-teal-50 dark:bg-[#0d9488]/20",
        text: "text-teal-800 dark:text-[#2dd4bf]",
        border: "border-teal-200 dark:border-[#0d9488]/40",
      };
    } else if (tLower.includes("workplace") || tLower.includes("work") || tLower.includes("construction")) {
      injuryTag = {
        label: "Work",
        bg: "bg-sky-50 dark:bg-[#0284c7]/20",
        text: "text-sky-700 dark:text-[#38bdf8]",
        border: "border-sky-200 dark:border-[#0284c7]/40",
      };
    } else {
      injuryTag = {
        label: "Other",
        bg: "bg-sky-50 dark:bg-[#0284c7]/20",
        text: "text-sky-700 dark:text-[#38bdf8]",
        border: "border-sky-200 dark:border-[#0284c7]/40",
      };
    }
  }

  const priorityChip =
    tLower.includes("surgical") || tLower.includes("urgent")
      ? {
          label: "Urgent",
          cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-[#e11d48]/20 dark:text-[#fb7185] dark:border-[#e11d48]/40",
        }
      : tLower.includes("transit") || tLower.includes("asylum") || tLower.includes("high")
      ? {
          label: "High",
          cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-[#d97706]/20 dark:text-[#fbbf24] dark:border-[#d97706]/40",
        }
      : null;

  // Percentage completion derived directly from the stage
  const pct = getStageProgress(
    matter.practice_key || matter.case_type,
    matter.stage,
    (matter as any).current_stage_key
  );

  const primaryAttorneyName = matter.assignedNames?.[0] || "Unassigned";
  const attorneyInitials =
    primaryAttorneyName === "Unassigned"
      ? "—"
      : primaryAttorneyName
          .split(" ")
          .filter(Boolean)
          .map((n) => n[0])
          .slice(0, 2)
          .join("")
          .toUpperCase() || "—";

  // Real dynamic date calculation (Task 12 & 16: Zero hardcoded mock dates)
  const isClosed = matter.stage === "CLOSED" || matter.stage === "closed";
  const deadlineDate = matter.metadata?.next_deadline;
  const deadlineReason = matter.metadata?.deadline_reason;

  const displayDate = isClosed
    ? "Closed"
    : deadlineDate
    ? format(new Date(deadlineDate), "MMM d")
    : matter.updated_at
    ? format(new Date(matter.updated_at), "MMM d")
    : "—";

  const cardBorderAccent =
    stageDef?.cardLeftBorder ||
    (matter.stage === MatterStage.INTAKE
      ? "border-l-[3.5px] border-l-blue-500"
      : matter.stage === MatterStage.CONSULT_DONE
      ? "border-l-[3.5px] border-l-amber-500"
      : matter.stage === MatterStage.RETAINED
      ? "border-l-[3.5px] border-l-emerald-500"
      : matter.stage === MatterStage.DOCS_PENDING
      ? "border-l-[3.5px] border-l-rose-500"
      : matter.stage === MatterStage.DOCS_COMPLETE
      ? "border-l-[3.5px] border-l-teal-500"
      : "border-l-[3.5px] border-l-indigo-500");

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative bg-white dark:bg-[#182348] border border-slate-200/90 dark:border-white/[0.08] rounded-xl p-3 shadow-xs hover:shadow-md transition-all cursor-grab active:cursor-grabbing select-none",
        cardBorderAccent
      )}
      {...attributes}
      {...listeners}
    >
      {/* Title & More Actions */}
      <div className="flex items-start justify-between gap-1.5">
        <div className="flex-1 min-w-0">
          <div
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/matters/${matter.id}`);
            }}
            className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer line-clamp-2 leading-tight break-words"
            title={matter.title}
          >
            {matter.title}
          </div>
          {matter.clients?.full_name && (
            <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              <User className="h-3 w-3 text-slate-400 dark:text-slate-400/80 shrink-0" />
              <span className="truncate">{matter.clients.full_name}</span>
            </div>
          )}
        </div>
        <div className="shrink-0" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] shrink-0"
                aria-label={`Options for ${matter.title}`}
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
              <DropdownMenuItem
                className="cursor-pointer text-xs font-semibold flex items-center gap-2"
                onClick={() => navigate(`/app/matters/${matter.id}`)}
              >
                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                Open Matter Detail
              </DropdownMenuItem>

              {allStages && allStages.length > 0 && onMoveStage && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="cursor-pointer text-xs font-semibold flex items-center gap-2">
                    <ArrowRightCircle className="h-3.5 w-3.5 text-amber-500" />
                    Move to stage...
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-64 overflow-y-auto rounded-xl">
                    {allStages.map((st) => (
                      <DropdownMenuItem
                        key={st.key}
                        disabled={st.key === matter.stage}
                        onClick={() => onMoveStage(st.key)}
                        className="cursor-pointer text-xs font-medium flex items-center gap-2"
                      >
                        <span className={cn("size-2 rounded-full", st.color)} />
                        {st.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Badges / Chips */}
      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        {formCode && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 dark:bg-[#0284c7]/20 dark:text-[#38bdf8] dark:border-[#0284c7]/40">
            {formCode}
          </span>
        )}
        {familyTag && (
          <span
            className={cn(
              "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
              familyTag.bg,
              familyTag.text,
              familyTag.border
            )}
          >
            {familyTag.label}
          </span>
        )}
        {injuryTag && (
          <span
            className={cn(
              "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
              injuryTag.bg,
              injuryTag.text,
              injuryTag.border
            )}
          >
            {injuryTag.label}
          </span>
        )}
        {priorityChip && (
          <span
            className={cn(
              "text-[10px] font-semibold px-2 py-0.5 rounded-full border",
              priorityChip.cls
            )}
          >
            {priorityChip.label}
          </span>
        )}
      </div>

      {/* Practice-specific detail lines (from spec sheets) */}
      {(matter.filing_number || (matter.metadata && Object.keys(matter.metadata).length > 0)) && (
        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.06] text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
          {matter.filing_number && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground shrink-0">Ref #</span>
              <span className="font-mono font-medium text-foreground truncate">{matter.filing_number}</span>
            </div>
          )}
          {matter.metadata?.court && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground truncate">Court</span>
              <span className="font-medium text-foreground truncate">{matter.metadata.court}</span>
            </div>
          )}
          {matter.metadata?.county && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground truncate">County</span>
              <span className="font-medium text-foreground truncate">{matter.metadata.county}</span>
            </div>
          )}
          {matter.metadata?.property_address && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground truncate">Property</span>
              <span className="font-medium text-foreground truncate">{matter.metadata.property_address}</span>
            </div>
          )}
          {matter.metadata?.employer_name && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground truncate">Employer</span>
              <span className="font-medium text-foreground truncate">{matter.metadata.employer_name}</span>
            </div>
          )}
          {matter.metadata?.entity_name && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground truncate">Entity</span>
              <span className="font-medium text-foreground truncate">{matter.metadata.entity_name}</span>
            </div>
          )}
          {matter.metadata?.decedent_name && (
            <div className="flex items-center justify-between gap-1">
              <span className="text-muted-foreground truncate">Estate</span>
              <span className="font-medium text-foreground truncate">{matter.metadata.decedent_name}</span>
            </div>
          )}
        </div>
      )}

      {/* Progress Bar + Percentage */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="h-1.5 flex-1 bg-slate-100 dark:bg-[#242f56] rounded-full overflow-hidden border border-slate-200/50 dark:border-transparent">
          <div
            className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-[#6366f1] to-[#818cf8]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-slate-400 shrink-0">
          {pct}%
        </span>
      </div>

      {/* Bottom Row: Date on left, Owner badge on right */}
      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-1" title={!isClosed && deadlineReason ? deadlineReason : undefined}>
          <Calendar className={cn("h-3 w-3 shrink-0", !isClosed && deadlineDate ? "text-amber-500" : "text-slate-400 dark:text-slate-400/80")} />
          <span className={cn("font-medium", !isClosed && deadlineDate && "text-amber-700 dark:text-amber-400 font-semibold")}>
            {displayDate}
          </span>
        </div>
        <div
          className={cn(
            "size-5 rounded-full font-black text-[9px] flex items-center justify-center shrink-0 shadow-xs",
            primaryAttorneyName === "Unassigned"
              ? "bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-300"
              : "bg-[#f59e0b] text-slate-950"
          )}
          title={primaryAttorneyName}
        >
          {attorneyInitials}
        </div>
      </div>
    </div>
  );
}
