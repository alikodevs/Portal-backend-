import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { 
  Briefcase, Search, Filter, MoreHorizontal, Calendar,
  Plus, Eye, Edit, Users, ChevronRight, LayoutGrid, List, FileText, Save, CheckCircle2, Download,
  Plane, Heart, Folder, ShieldAlert, AlertTriangle, Layers
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { StageBoard } from "@/components/workflow/StageBoard";
import { getStagesForPractice, getStageProgress, resolveStageColumnIndex } from "@/lib/workflowStages";
import { logAudit } from "@/hooks/useAuditLog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMatters, useCreateMatter, useUpdateMatter, useClients } from "@/hooks/useStaffData";
import { useToast } from "@/hooks/use-toast";
import { getUSCISForms } from "@/lib/api";
import { httpClient, DEFAULT_TENANT_ID } from "@/services";
import { useAllAssignments } from "@/hooks/useEmployees";
import { format } from "date-fns";
import { caseTypeLabels, matterStageLabels, CaseType, MatterStage } from "@/lib/types";
import AssignmentManager from "@/components/staff/AssignmentManager";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { matterBelongsToPractice, isActivePracticeMatter } from "@/lib/practiceManagement";
import { getEnabledPracticeAreas } from "@/components/layout/staff-nav-config";
import { useAuth } from "@/hooks/useAuth";
import { isSuperAdmin, hasPermission } from "@/lib/permissions";
import { downloadCsv } from "@/lib/csvExport";
import { DataTablePagination } from "@/components/shared/DataTablePagination";
import {
  CANONICAL_PRACTICES,
  CANONICAL_PRACTICE_LIST,
  normalizePracticeKey,
  deduplicateMatterTypes,
  formatPracticeTitle,
  formatPracticeCasesTitle,
  getPracticeColor,
  type CanonicalPracticeKey,
} from "@/lib/practiceRegistry";

const stageColors: Record<string, string> = {
  INTAKE: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30",
  CONSULT_DONE: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  RETAINED: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  DOCS_PENDING: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/30",
  DOCS_COMPLETE: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-400 dark:border-teal-500/30",
  PREP: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30",
  REVIEW: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30",
  FILED: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
  DECISION: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-400 dark:border-fuchsia-500/30",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30",
};

const MattersPage = () => {
  const navigate = useNavigate();
  const { data: matters = [], isLoading } = useMatters();
  const { data: clients = [] } = useClients();
  const { data: assignments = [] } = useAllAssignments();
  const createMatter = useCreateMatter();
  const updateMatter = useUpdateMatter();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const isSuper = isSuperAdmin(user);
  const canViewAllMatters = isSuper || hasPermission(user, "view_all_matters");
  const myEmployeeId = (user as any)?.employee_id || (user as any)?.id;

  const typeFilter = searchParams.get("type");
  const rawPracticeParam = searchParams.get("practice");
  const canonicalPracticeParam = rawPracticeParam ? normalizePracticeKey(rawPracticeParam) : null;
  const matterTypeParam = searchParams.get("matterType");
  const statusParam = searchParams.get("status");
  const stageParam = searchParams.get("stage");
  const newParam = searchParams.get("new");
  const { data: configuration } = useSuiteConfiguration();
  const [configuredType, setConfiguredType] = useState(matterTypeParam || "");
  
  const isPracticeFiltered = Boolean(canonicalPracticeParam || typeFilter);
  const [searchQuery, setSearchQuery] = useState("");
  const [practiceFilter, setPracticeFilter] = useState("all");
  const [attorneyFilter, setAttorneyFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState<string>(stageParam || "all");
  const [view, setView] = useState<"board" | "table">(isPracticeFiltered ? "board" : "table");
  const [boardPracticeSelector, setBoardPracticeSelector] = useState<CanonicalPracticeKey>(
    canonicalPracticeParam || "immigration"
  );
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(newParam === "1");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [togglesVersion, setTogglesVersion] = useState(0);

  // Synchronize with practice toggle switch events in real time
  useEffect(() => {
    const handleTogglesChange = () => {
      setTogglesVersion((v) => v + 1);
    };
    window.addEventListener("serawit:practice-toggles-changed", handleTogglesChange);
    window.addEventListener("storage", handleTogglesChange);
    return () => {
      window.removeEventListener("serawit:practice-toggles-changed", handleTogglesChange);
      window.removeEventListener("storage", handleTogglesChange);
    };
  }, []);

  // Enabled practice areas from configuration & live user settings
  const enabledNavPractices = useMemo(() => {
    return getEnabledPracticeAreas(configuration?.areas);
  }, [configuration?.areas, togglesVersion]);

  // Check if active practice is turned off (Task 5 & 14)
  const isPracticeDisabled = useMemo(() => {
    if (!canonicalPracticeParam) return false;
    // Do not flag as disabled while backend suite configuration is still loading
    if (!configuration?.areas || configuration.areas.length === 0) return false;
    // If the practice is in enabledNavPractices, it is ON
    const isEnabled = enabledNavPractices.some(
      (p) => normalizePracticeKey(p.key) === canonicalPracticeParam
    );
    return !isEnabled;
  }, [canonicalPracticeParam, enabledNavPractices, configuration?.areas]);

  // Active board practice key
  const activeBoardPracticeKey = useMemo<CanonicalPracticeKey>(() => {
    if (canonicalPracticeParam) return canonicalPracticeParam;
    if (practiceFilter !== "all") {
      const norm = normalizePracticeKey(practiceFilter);
      if (norm) return norm;
    }
    return boardPracticeSelector || "immigration";
  }, [canonicalPracticeParam, practiceFilter, boardPracticeSelector]);

  // Dynamic board stages for the active practice (Task 2 & 3)
  const activeStages = useMemo(() => {
    return getStagesForPractice(activeBoardPracticeKey);
  }, [activeBoardPracticeKey]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, practiceFilter, stageFilter, attorneyFilter, typeFilter, canonicalPracticeParam, matterTypeParam]);

  useEffect(() => {
    if (stageParam) setStageFilter(stageParam);
    if (newParam === "1") setIsCreateDialogOpen(true);
    if (matterTypeParam) setConfiguredType(matterTypeParam);
    if (canonicalPracticeParam) {
      setView("board");
      setBoardPracticeSelector(canonicalPracticeParam);
    } else {
      setView("table");
      setPracticeFilter("all");
    }
  }, [stageParam, newParam, matterTypeParam, canonicalPracticeParam]);

  const [assignOpen, setAssignOpen] = useState<string | null>(null);
  const [viewMatter, setViewMatter] = useState<any>(null);
  const [editMatter, setEditMatter] = useState<any>(null);
  const [matterFormState, setMatterFormState] = useState({
    uscis_form_code: "none",
    receipt_number: "",
    case_notes: "",
  });
  const [isSavingForm, setIsSavingForm] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: uscisFormsData } = useQuery({
    queryKey: ["uscis-forms"],
    queryFn: getUSCISForms,
  });

  const { data: viewMatterIntakes = [] } = useQuery({
    queryKey: ["matter-intakes", viewMatter?.id],
    queryFn: () => httpClient.get<any[]>("/intakes", { matter_id: viewMatter.id }),
    enabled: !!viewMatter?.id,
  });

  useEffect(() => {
    if (!viewMatter) return;
    const saved = Array.isArray(viewMatterIntakes)
      ? viewMatterIntakes.find((i: any) => i.step_key === "matter_form")
      : null;
    const responses = (saved?.responses || {}) as Record<string, any>;
    setMatterFormState({
      uscis_form_code: responses.uscis_form_code || "none",
      receipt_number: responses.receipt_number || viewMatter.filing_number || "",
      case_notes: responses.case_notes || "",
    });
  }, [viewMatter, viewMatterIntakes]);

  const handleSaveMatterForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewMatter?.id) return;
    setIsSavingForm(true);
    try {
      await httpClient.post("/intakes", {
        matter_id: viewMatter.id,
        client_id: viewMatter.client_id || null,
        tenant_id: viewMatter.tenant_id || DEFAULT_TENANT_ID,
        step_key: "matter_form",
        responses: {
          uscis_form_code: matterFormState.uscis_form_code === "none" ? "" : matterFormState.uscis_form_code,
          receipt_number: matterFormState.receipt_number.trim(),
          case_notes: matterFormState.case_notes.trim(),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["matter-intakes", viewMatter.id] });
      toast({ title: "Matter Form Saved", description: "Form code, filing number, and notes updated." });
    } catch (err: any) {
      toast({ title: "Failed to save case form", description: err.message, variant: "destructive" });
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleEditMatterSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editMatter) return;
    try {
      await updateMatter.mutateAsync({
        id: editMatter.id,
        title: editMatter.title,
        stage: editMatter.stage,
        filing_number: (editMatter as any).filing_number || null,
      } as any);
      setEditMatter(null);
      toast({ title: "Matter updated successfully" });
    } catch (err: any) {
      toast({ title: "Failed to update matter", description: err.message, variant: "destructive" });
    }
  };

  // Two-Tier New Matter Form State (Tasks 6, 7 & 22)
  const [newPracticeKey, setNewPracticeKey] = useState<CanonicalPracticeKey>(
    canonicalPracticeParam || "immigration"
  );
  const [newMatter, setNewMatter] = useState<{
    title: string;
    case_type: string;
    matter_type_id: string;
    stage: string;
    client_id: string;
    filing_number: string;
    case_notes: string;
    metadata: Record<string, any>;
  }>({
    title: "",
    case_type: "GREEN_CARD",
    matter_type_id: "",
    stage: "intake_eligibility",
    client_id: "",
    filing_number: "",
    case_notes: "",
    metadata: {},
  });

  // When practice changes in modal, set first valid matter type & initial stage
  useEffect(() => {
    const typesForPractice = deduplicateMatterTypes(
      (configuration?.types || []).filter((t) => {
        const area = (configuration?.areas || []).find((a) => a.id === t.practice_area_id);
        return area ? normalizePracticeKey(area.key) === newPracticeKey : false;
      })
    );
    const firstTypeId = typesForPractice[0]?.id || "";
    const stages = getStagesForPractice(newPracticeKey);
    const firstStageKey = stages[0]?.key || "intake";

    setNewMatter((prev) => ({
      ...prev,
      matter_type_id: firstTypeId,
      stage: firstStageKey,
    }));
  }, [newPracticeKey, configuration]);

  // Title auto-suggest: Client Last Name – Case Type (Task 22)
  const handleAutoSuggestTitle = (clientId: string, typeId: string, practiceKey: CanonicalPracticeKey) => {
    const selClient = clients.find((c) => c.id === clientId);
    const clientName = selClient?.full_name || "";
    const clientLastName = clientName.split(" ").filter(Boolean).pop() || "Client";
    const selType = (configuration?.types || []).find((t) => t.id === typeId);
    const typeLabel = selType?.name || CANONICAL_PRACTICES[practiceKey]?.name || "Matter";
    return `${clientLastName} – ${typeLabel}`;
  };

  const immigrationTypes = new Set(["GREEN_CARD", "CITIZENSHIP", "TPS", "FAMILY_PETITION", "ASYLUM", "OTHER_IMMIGRATION", "NOT_SURE"]);

  const activePracticeArea = canonicalPracticeParam
    ? configuration?.areas.find((a) => normalizePracticeKey(a.key) === canonicalPracticeParam) || {
        id: canonicalPracticeParam,
        key: canonicalPracticeParam,
        name: CANONICAL_PRACTICES[canonicalPracticeParam]?.name || canonicalPracticeParam,
        enabled: true,
      }
    : undefined;

  const assignmentsByMatter = new Map<string, typeof assignments>();
  (assignments ?? []).forEach((a) => {
    const arr = assignmentsByMatter.get(a.matter_id) ?? [];
    arr.push(a);
    assignmentsByMatter.set(a.matter_id, arr);
  });

  const filteredMatters = matters.filter((matter) => {
    const clientName = (matter as any)?.client?.full_name || (matter as any)?.clients?.full_name || "";
    const matchesSearch =
      matter.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      Boolean((matter as any).filing_number && (matter as any).filing_number.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const norm = (val?: string | null) => (val ?? "").toLowerCase().replace(/[\s-_]+/g, "");
    const targetStageIdx =
      stageFilter === "all"
        ? -1
        : activeStages.findIndex((s) => norm(s.key) === norm(stageFilter));
    const matchesStage =
      stageFilter === "all" ||
      (targetStageIdx >= 0
        ? resolveStageColumnIndex(activeStages, (matter as any).current_stage_key || matter.stage) === targetStageIdx
        : norm(matter.stage) === norm(stageFilter) || norm((matter as any).current_stage_key) === norm(stageFilter));

    const matchesType = typeFilter !== "immigration" || immigrationTypes.has(matter.case_type as string);
    const matchesPracticeParam =
      !activePracticeArea ||
      matterBelongsToPractice(matter as any, activePracticeArea as any, configuration?.types ?? []);
    const matchesMatterType =
      !matterTypeParam || (matter as any).matter_type_id === matterTypeParam;
    const matchesStatus =
      statusParam !== "active" || isActivePracticeMatter(matter as any);

    const filterArea =
      practiceFilter !== "all"
        ? configuration?.areas.find(
            (a) => normalizePracticeKey(a.key) === normalizePracticeKey(practiceFilter)
          ) || { id: practiceFilter, key: practiceFilter, enabled: true }
        : null;

    const matchesPracticeFilter =
      !filterArea ||
      matterBelongsToPractice(matter as any, filterArea as any, configuration?.types ?? []);

    const assigned = assignmentsByMatter.get(matter.id) ?? [];
    const attorneyNames = assigned.map((a) => a.employees?.full_name?.toLowerCase() || "");
    const matchesAttorney =
      attorneyFilter === "all" ||
      attorneyNames.some((n) => n.includes(attorneyFilter.toLowerCase()));

    const isAssignedToMe =
      canViewAllMatters ||
      !myEmployeeId ||
      (Array.isArray(matter.assigned_staff_ids) && matter.assigned_staff_ids.includes(myEmployeeId)) ||
      assigned.some((a) => a.employee_id === myEmployeeId);

    return (
      matchesSearch &&
      matchesStage &&
      matchesType &&
      matchesPracticeParam &&
      matchesMatterType &&
      matchesStatus &&
      matchesPracticeFilter &&
      matchesAttorney &&
      isAssignedToMe
    );
  });

  const paginatedMatters = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredMatters.slice(start, start + pageSize);
  }, [filteredMatters, page, pageSize]);

  // Dynamic KPI counts computed directly from real matters (Active = not closed)
  const openMattersCount = matters.filter((m) => isActivePracticeMatter(m as any)).length;
  const closedMattersCount = matters.filter((m) => !isActivePracticeMatter(m as any)).length;

  const handleCreateMatter = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!newMatter.title.trim()) return;

    try {
      // Criteria 7: Automatic statutory/court deadline calculations with precise legal reasons
      let calculatedDeadline: string | null = null;
      let calculatedReason: string | null = null;

      if (newPracticeKey === "personal_injury" && newMatter.metadata.incident_date) {
        const d = new Date(newMatter.metadata.incident_date);
        d.setFullYear(d.getFullYear() + 3);
        calculatedDeadline = d.toISOString().split("T")[0];
        calculatedReason = "3 years from accident date (Washington RCW 4.16.080(2))";
      } else if (newPracticeKey === "criminal" && newMatter.metadata.arraignment_date) {
        const d = new Date(newMatter.metadata.arraignment_date);
        const isCustody = newMatter.metadata.custody_status === "in_custody";
        d.setDate(d.getDate() + (isCustody ? 60 : 90));
        calculatedDeadline = d.toISOString().split("T")[0];
        calculatedReason = `${isCustody ? "60 days" : "90 days"} from arraignment (Speedy trial ${isCustody ? "in custody" : "released"} · CrR 3.3)`;
      } else if (newPracticeKey === "family" && newMatter.metadata.service_date) {
        const d = new Date(newMatter.metadata.service_date);
        d.setDate(d.getDate() + 90);
        calculatedDeadline = d.toISOString().split("T")[0];
        calculatedReason = "90-day waiting period from service before divorce finalization (RCW 26.09.030)";
      } else if (newPracticeKey === "estate_planning" && newMatter.metadata.newspaper_notice_date) {
        const d = new Date(newMatter.metadata.newspaper_notice_date);
        d.setMonth(d.getMonth() + 4);
        calculatedDeadline = d.toISOString().split("T")[0];
        calculatedReason = "4 months from first publication of notice to creditors (RCW 11.40.051)";
      }

      const mergedMetadata = {
        ...newMatter.metadata,
        ...(calculatedDeadline ? { next_deadline: calculatedDeadline, deadline_reason: calculatedReason } : {}),
      };

      const created = await createMatter.mutateAsync({
        title: newMatter.title.trim(),
        case_type: newMatter.case_type || "GENERAL",
        stage: newMatter.stage || "INTAKE",
        current_stage_key: newMatter.stage || "intake",
        matter_type_id: newMatter.matter_type_id || null,
        client_id: newMatter.client_id || null,
        practice_key: newPracticeKey,
        filing_number: newMatter.filing_number.trim() || null,
        metadata: mergedMetadata,
      } as any);

      if (created?.id) {
        if (newMatter.filing_number.trim() || newMatter.case_notes.trim()) {
          await httpClient.post("/intakes", {
            matter_id: created.id,
            client_id: newMatter.client_id || null,
            tenant_id: created.tenant_id || DEFAULT_TENANT_ID,
            step_key: "matter_form",
            responses: {
              filing_number: newMatter.filing_number.trim(),
              case_notes: newMatter.case_notes.trim(),
              ...mergedMetadata,
            },
          }).catch(() => null);
        }
        await logAudit({
          action: "matter.created",
          entity_type: "matter",
          entity_id: created.id,
          metadata: { title: created.title, practice: newPracticeKey },
        });
      }

      setIsCreateDialogOpen(false);
      setNewMatter({
        title: "",
        case_type: "GENERAL",
        matter_type_id: "",
        stage: "intake",
        client_id: "",
        filing_number: "",
        case_notes: "",
        metadata: {},
      });
      toast({ title: "Matter Created Successfully" });
    } catch (err: any) {
      toast({
        title: "Failed to create matter",
        description: err.message || "An error occurred while creating the matter.",
        variant: "destructive",
      });
    }
  };

  const handleStageChange = async (id: string, stage: string, from?: string | null) => {
    await updateMatter.mutateAsync({ id, stage: stage as any, current_stage_key: stage });
    await logAudit({
      action: "matter.stage_changed",
      entity_type: "matter",
      entity_id: id,
      metadata: { from: from ?? null, to: stage },
    });
  };

  // Human-readable titles (Task 8: Never show internal underscores)
  const pageTitle = canonicalPracticeParam
    ? formatPracticeCasesTitle(canonicalPracticeParam)
    : typeFilter === "immigration"
    ? "Immigration Matters"
    : canViewAllMatters
    ? "All Matters"
    : "My Assigned Matters";

  const pageSubtitle = canonicalPracticeParam
    ? `${formatPracticeTitle(canonicalPracticeParam)} matters by stage · drag cards to move`
    : "Every matter across active practice areas";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "min-w-0 w-full max-w-full overflow-hidden flex flex-col flex-1",
        view === "board" ? "space-y-3 pb-0" : isPracticeFiltered ? "space-y-3 pb-2" : "space-y-6 pb-12"
      )}
    >
      {/* Task 5 & 14: Warning banner for turned-off practices */}
      {isPracticeDisabled && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="text-xs">
            <span className="font-bold">This practice is currently turned off in Settings.</span>{" "}
            You can view, edit, and close existing matters, but new matters cannot be created for this practice.
          </div>
        </div>
      )}

      {/* Header matching exact styling */}
      <div className={cn("flex flex-col sm:flex-row sm:items-center sm:justify-between", isPracticeFiltered ? "gap-2" : "gap-4")}>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "rounded-xl text-white flex items-center justify-center shadow-sm shrink-0",
              isPracticeFiltered ? "h-9 w-9" : "h-11 w-11 rounded-2xl"
            )}
            style={{
              backgroundColor: canonicalPracticeParam ? getPracticeColor(canonicalPracticeParam) : "#4F46E5",
            }}
          >
            {isPracticeFiltered ? (
              <LayoutGrid className="h-5 w-5 stroke-[2.2]" />
            ) : (
              <Briefcase className="h-5 w-5 stroke-[2.2]" />
            )}
          </div>
          <div>
            <h1 className={cn("font-extrabold tracking-tight text-foreground", isPracticeFiltered ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl")}>
              {pageTitle}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              {pageSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* View toggle */}
          <div className="flex items-center p-1 rounded-xl bg-card border border-border shadow-xs">
            <button
              onClick={() => setView("board")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition",
                view === "board"
                  ? "bg-raised text-foreground font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Board
            </button>
            <button
              onClick={() => setView("table")}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition",
                view === "table"
                  ? "bg-raised text-foreground font-bold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>

          {!isPracticeFiltered && (
            <Button
              variant="outline"
              className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-3.5 flex items-center gap-1.5"
              onClick={() => {
                downloadCsv(
                  `matters-${new Date().toISOString().slice(0, 10)}.csv`,
                  ["Title", "Client", "Case Type", "Stage", "Filing Number", "Next Deadline", "Created"],
                  filteredMatters.map((m: any) => [
                    m.title || "",
                    m.client?.full_name || m.clients?.full_name || "",
                    m.case_type || "",
                    m.current_stage_key || m.stage || "",
                    m.filing_number || "",
                    m.next_deadline ? format(new Date(m.next_deadline), "yyyy-MM-dd") : "",
                    m.created_at ? format(new Date(m.created_at), "yyyy-MM-dd") : "",
                  ])
                );
                toast({ title: "Matters Exported", description: `Downloaded ${filteredMatters.length} matter(s) to CSV.` });
              }}
            >
              <Download className="h-3.5 w-3.5 text-muted-foreground" />
              Export
            </Button>
          )}

          {/* Task 5: Hide New Matter button when practice is turned off */}
          {!isPracticeDisabled && (
            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5">
                  <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                  New Matter
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-xl max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Create New Matter</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreateMatter} className="space-y-4 py-2">
                  {/* Step 1: Practice Area Selection (Tasks 6 & 7) */}
                  <div className="space-y-2">
                    <Label>Practice Area *</Label>
                    <Select
                      value={newPracticeKey}
                      onValueChange={(v) => {
                        const pk = v as CanonicalPracticeKey;
                        setNewPracticeKey(pk);
                        const autoTitle = handleAutoSuggestTitle(newMatter.client_id, newMatter.matter_type_id, pk);
                        setNewMatter((prev) => ({ ...prev, title: autoTitle }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select Practice Area" />
                      </SelectTrigger>
                      <SelectContent>
                        {enabledNavPractices.map((p) => {
                          const norm = normalizePracticeKey(p.key);
                          if (!norm) return null;
                          return (
                            <SelectItem key={p.key} value={norm}>
                              <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.colorDot }} />
                                {p.title}
                              </div>
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Step 2: Case Type Selection */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Matter Type *</Label>
                      <Select
                        value={newMatter.matter_type_id}
                        onValueChange={(v) => {
                          setNewMatter((prev) => {
                            const sel = (configuration?.types || []).find((t) => t.id === v);
                            const autoTitle = handleAutoSuggestTitle(prev.client_id, v, newPracticeKey);
                            return {
                              ...prev,
                              matter_type_id: v,
                              case_type: sel?.key || prev.case_type,
                              title: autoTitle,
                            };
                          });
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select matter type" />
                        </SelectTrigger>
                        <SelectContent>
                          {deduplicateMatterTypes(
                            (configuration?.types || []).filter((t) => {
                              const area = (configuration?.areas || []).find((a) => a.id === t.practice_area_id);
                              return area ? normalizePracticeKey(area.key) === newPracticeKey : false;
                            })
                          ).map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Initial Stage</Label>
                      <Select
                        value={newMatter.stage}
                        onValueChange={(v) => setNewMatter({ ...newMatter, stage: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select initial stage" />
                        </SelectTrigger>
                        <SelectContent>
                          {getStagesForPractice(newPracticeKey).map((s) => (
                            <SelectItem key={s.key} value={s.key}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Client Selection */}
                  <div className="space-y-2">
                    <Label>Client *</Label>
                    <Select
                      value={newMatter.client_id}
                      onValueChange={(v) => {
                        setNewMatter((prev) => ({
                          ...prev,
                          client_id: v,
                          title: handleAutoSuggestTitle(v, prev.matter_type_id, newPracticeKey),
                        }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a client" />
                      </SelectTrigger>
                      <SelectContent>
                        {clients.map((client) => (
                          <SelectItem key={client.id} value={client.id}>
                            {client.full_name} ({client.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Auto-suggested Matter Title (Task 22) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label>Matter Title *</Label>
                      <span className="text-[11px] text-muted-foreground">Auto-generated · Editable</span>
                    </div>
                    <Input
                      required
                      value={newMatter.title}
                      onChange={(e) => setNewMatter({ ...newMatter, title: e.target.value })}
                      placeholder="e.g. Aliko – I-485 Adjustment of Status"
                    />
                  </div>

                  {/* Step 3: Practice-Specific Fields (Task 7) */}
                  <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                      <FileText className="h-3.5 w-3.5 text-primary" />
                      {CANONICAL_PRACTICES[newPracticeKey]?.name} Matter Details
                    </div>

                    {/* Immigration Fields */}
                    {newPracticeKey === "immigration" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Receipt / IOE Number</Label>
                          <Input
                            placeholder="e.g. IOE-0912345678"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Alien Registration (A-Number)</Label>
                          <Input
                            placeholder="e.g. A-123-456-789"
                            value={newMatter.metadata.a_number || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, a_number: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Priority Date</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.priority_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, priority_date: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Field Office / Service Center</Label>
                          <Input
                            placeholder="e.g. Seattle Field Office"
                            value={newMatter.metadata.field_office || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, field_office: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Personal Injury Fields */}
                    {newPracticeKey === "personal_injury" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Incident / Accident Date</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.incident_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, incident_date: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">At-Fault Party Name</Label>
                          <Input
                            placeholder="e.g. John Doe"
                            value={newMatter.metadata.at_fault_party || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, at_fault_party: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Insurer + Claim #</Label>
                          <Input
                            placeholder="e.g. State Farm · 49-K221"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Policy Limits</Label>
                          <Input
                            placeholder="e.g. $100k / $300k"
                            value={newMatter.metadata.policy_limits || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, policy_limits: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label className="text-xs">Statute of Limitations (Auto 3-Year)</Label>
                          <Input
                            disabled
                            className="bg-muted text-muted-foreground font-medium text-xs"
                            value={
                              newMatter.metadata.incident_date
                                ? (() => {
                                    const d = new Date(newMatter.metadata.incident_date);
                                    d.setFullYear(d.getFullYear() + 3);
                                    return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} (3 years from incident · RCW 4.16.080(2))`;
                                  })()
                                : "Automatically calculated 3 years from incident date"
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Family Law Fields */}
                    {newPracticeKey === "family" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">County</Label>
                          <Input
                            placeholder="e.g. King County"
                            value={newMatter.metadata.county || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, county: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Cause / Case Number</Label>
                          <Input
                            placeholder="e.g. 26-3-01234-1 SEA"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Opposing Party Name</Label>
                          <Input
                            placeholder="e.g. Jane Doe"
                            value={newMatter.metadata.opposing_party || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, opposing_party: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Opposing Counsel</Label>
                          <Input
                            placeholder="e.g. J. Smith, Esq."
                            value={newMatter.metadata.opposing_counsel || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, opposing_counsel: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Children Involved?</Label>
                          <Select
                            value={newMatter.metadata.has_children || "no"}
                            onValueChange={(v) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, has_children: v },
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="no">No minor children</SelectItem>
                              <SelectItem value="yes">Yes, minor children involved</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Date of Service (Starts 90-Day Clock)</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.service_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, service_date: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Criminal Defense Fields */}
                    {newPracticeKey === "criminal" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Court</Label>
                          <Input
                            placeholder="e.g. King County District Court"
                            value={newMatter.metadata.court || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, court: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Court Case Number</Label>
                          <Input
                            placeholder="e.g. 6Z1234567"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Primary Charges</Label>
                          <Input
                            placeholder="e.g. DUI / Reckless Driving"
                            value={newMatter.metadata.charges || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, charges: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Custody Status</Label>
                          <Select
                            value={newMatter.metadata.custody_status || "released"}
                            onValueChange={(v) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, custody_status: v },
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="released">Released / On Bail (90-day speedy trial)</SelectItem>
                              <SelectItem value="in_custody">In Custody (60-day speedy trial)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Arraignment Date</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.arraignment_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, arraignment_date: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Business & Corporate Fields */}
                    {newPracticeKey === "business" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Entity Name</Label>
                          <Input
                            placeholder="e.g. Abebe Foods LLC"
                            value={newMatter.metadata.entity_name || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, entity_name: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Entity Type</Label>
                          <Select
                            value={newMatter.metadata.entity_type || "LLC"}
                            onValueChange={(v) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, entity_type: v },
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="LLC">Limited Liability Company (LLC)</SelectItem>
                              <SelectItem value="Corporation">Corporation (C-Corp / S-Corp)</SelectItem>
                              <SelectItem value="Partnership">Partnership (LLP / LP)</SelectItem>
                              <SelectItem value="Sole Proprietorship">Sole Proprietorship</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">UBI / Registration #</Label>
                          <Input
                            placeholder="e.g. 604 123 456"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Counterparty</Label>
                          <Input
                            placeholder="e.g. Rainier Distributors"
                            value={newMatter.metadata.counterparty || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, counterparty: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">State of Formation</Label>
                          <Input
                            placeholder="e.g. WA"
                            value={newMatter.metadata.state || "WA"}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, state: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Real Estate Fields */}
                    {newPracticeKey === "real_estate" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Property Address</Label>
                          <Input
                            placeholder="e.g. 4521 Rainier Ave S"
                            value={newMatter.metadata.property_address || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, property_address: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Parcel #</Label>
                          <Input
                            placeholder="e.g. 12345-6789"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Client Role</Label>
                          <Select
                            value={newMatter.metadata.role || "buyer"}
                            onValueChange={(v) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, role: v },
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="buyer">Buyer</SelectItem>
                              <SelectItem value="seller">Seller</SelectItem>
                              <SelectItem value="landlord">Landlord</SelectItem>
                              <SelectItem value="tenant">Tenant</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Closing Date</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.closing_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, closing_date: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label className="text-xs">Escrow Company</Label>
                          <Input
                            placeholder="e.g. Chicago Title"
                            value={newMatter.metadata.escrow_company || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, escrow_company: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Estate Planning Fields */}
                    {newPracticeKey === "estate_planning" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Client / Decedent Name</Label>
                          <Input
                            placeholder="e.g. Estate of T. Wolde"
                            value={newMatter.metadata.decedent_name || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, decedent_name: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Probate Case # (if applicable)</Label>
                          <Input
                            placeholder="e.g. 26-4-01234-1 SEA"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Personal Representative / Executor</Label>
                          <Input
                            placeholder="e.g. H. Wolde"
                            value={newMatter.metadata.personal_rep || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, personal_rep: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Estimated Estate Value</Label>
                          <Input
                            placeholder="e.g. $640,000"
                            value={newMatter.metadata.estate_value || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, estate_value: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Date of Death (Probate)</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.date_of_death || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, date_of_death: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label className="text-xs">Newspaper Notice Date (Starts 4-Month Creditor Clock)</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.newspaper_notice_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, newspaper_notice_date: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}

                    {/* Employment Law Fields */}
                    {newPracticeKey === "employment" && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Employer Name</Label>
                          <Input
                            placeholder="e.g. Northwest Logistics Inc."
                            value={newMatter.metadata.employer_name || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, employer_name: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Agency / EEOC Charge #</Label>
                          <Input
                            placeholder="e.g. 551-2026-01234"
                            value={newMatter.filing_number}
                            onChange={(e) => setNewMatter({ ...newMatter, filing_number: e.target.value })}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Date of Adverse Action</Label>
                          <Input
                            type="date"
                            value={newMatter.metadata.adverse_date || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, adverse_date: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Claim Types</Label>
                          <Input
                            placeholder="e.g. Discrimination, Retaliation"
                            value={newMatter.metadata.claim_types || ""}
                            onChange={(e) =>
                              setNewMatter({
                                ...newMatter,
                                metadata: { ...newMatter.metadata, claim_types: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Case Notes &amp; Intake Summary</Label>
                    <Textarea
                      rows={2}
                      placeholder="Key facts, priority deadlines, or intake summary..."
                      value={newMatter.case_notes}
                      onChange={(e) => setNewMatter({ ...newMatter, case_notes: e.target.value })}
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full btn-gold font-bold"
                    disabled={createMatter.isPending || !newMatter.title.trim() || !newMatter.client_id}
                  >
                    {createMatter.isPending ? "Creating Matter..." : "Create Matter"}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Task 11: Dynamic KPI Summary Cards for All Matters */}
      {!isPracticeFiltered && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
          <Card className="rounded-2xl border border-border/70 bg-card p-4 relative overflow-hidden shadow-xs hover:shadow-md transition">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm">
                <Briefcase className="h-5 w-5 stroke-[2.2]" />
              </div>
              <div>
                <p className="text-2xl font-black tracking-tight text-foreground">{openMattersCount}</p>
                <p className="text-xs font-medium text-muted-foreground mt-0.5">Open matters</p>
              </div>
            </div>
          </Card>

          {/* Enabled practice cards */}
          {enabledNavPractices.map((p) => {
            const normKey = normalizePracticeKey(p.key);
            if (!normKey) return null;
            const def = CANONICAL_PRACTICES[normKey];
            const count = matters.filter((m) => {
              const belongs = matterBelongsToPractice(m as any, { key: normKey } as any, configuration?.types ?? []);
              return belongs && isActivePracticeMatter(m as any);
            }).length;
            const Icon = def?.icon || Briefcase;

            return (
              <Card
                key={normKey}
                onClick={() => navigate(p.casesUrl)}
                className="rounded-2xl border border-border/70 bg-card p-4 relative overflow-hidden shadow-xs hover:shadow-md transition cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0 shadow-sm"
                    style={{ backgroundColor: p.colorDot }}
                  >
                    <Icon className="h-5 w-5 stroke-[2.2]" />
                  </div>
                  <div>
                    <p className="text-2xl font-black tracking-tight text-foreground">{count}</p>
                    <p className="text-xs font-medium text-muted-foreground mt-0.5 truncate max-w-[120px]">
                      {p.title}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}

          <Card className="rounded-2xl border border-border/70 bg-card p-4 relative overflow-hidden shadow-xs hover:shadow-md transition">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#334155] text-white flex items-center justify-center shrink-0 shadow-sm">
                <Folder className="h-5 w-5 stroke-[2.2]" />
              </div>
              <div>
                <p className="text-2xl font-black tracking-tight text-foreground">{closedMattersCount}</p>
                <p className="text-xs font-medium text-muted-foreground mt-0.5">Closed this year</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Search & Filters Bar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={isPracticeFiltered ? `Search ${formatPracticeTitle(canonicalPracticeParam || "immigration")} matters, clients, receipt numbers...` : "Search matters, clients, receipt or claim numbers..."}
              className="pl-10 h-8.5 rounded-xl bg-card border-border text-xs w-full shadow-xs"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 justify-end">
            {!isPracticeFiltered && (
              <Select value={practiceFilter} onValueChange={setPracticeFilter}>
                <SelectTrigger className="w-[155px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
                  <SelectValue placeholder="All practices" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="all">All practices</SelectItem>
                  {/* Task 14: Show enabled practices + disabled practices with matters marked as (off) */}
                  {CANONICAL_PRACTICE_LIST.map((p) => {
                    const isEnabled = enabledNavPractices.some((en) => normalizePracticeKey(en.key) === p.key);
                    const matterCount = matters.filter((m) =>
                      matterBelongsToPractice(m as any, { key: p.key } as any, configuration?.types ?? [])
                    ).length;

                    if (!isEnabled && matterCount === 0) return null;

                    return (
                      <SelectItem key={p.key} value={p.key}>
                        {p.name} {!isEnabled ? "(off)" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}

            {/* Task 3: Stage dropdown synchronized with active stages */}
            <Select value={stageFilter} onValueChange={setStageFilter}>
              <SelectTrigger className="w-[135px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
                <SelectValue placeholder="All stages" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All stages</SelectItem>
                {activeStages.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={attorneyFilter} onValueChange={setAttorneyFilter}>
              <SelectTrigger className="w-[140px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
                <SelectValue placeholder="All attorneys" />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">All attorneys</SelectItem>
                {Array.from(
                  new Set(
                    assignments
                      .map((a: any) => a.employee?.full_name)
                      .filter((n: any): n is string => Boolean(n))
                  )
                )
                  .sort((a, b) => a.localeCompare(b))
                  .map((name) => (
                    <SelectItem key={name} value={name.toLowerCase()}>
                      {name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Task 4: In Board view without single-practice filter, provide Board Practice Selector */}
        {view === "board" && !isPracticeFiltered && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 border-b border-border/40">
            <span className="text-[11px] font-semibold text-muted-foreground mr-1.5 shrink-0 flex items-center gap-1">
              <Layers className="h-3 w-3" /> Practice Board:
            </span>
            {enabledNavPractices.map((p) => {
              const normKey = normalizePracticeKey(p.key);
              if (!normKey) return null;
              const active = activeBoardPracticeKey === normKey;
              return (
                <button
                  key={p.key}
                  onClick={() => {
                    setBoardPracticeSelector(normKey);
                    setStageFilter("all");
                  }}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-semibold transition border flex items-center gap-1.5 shrink-0",
                    active
                      ? "bg-raised text-foreground font-bold shadow-xs border-primary/40"
                      : "bg-card text-muted-foreground hover:text-foreground border-border/70"
                  )}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.colorDot }} />
                  {p.title}
                </button>
              );
            })}
          </div>
        )}

        {/* A4: Show stage chips only when one practice is filtered */}
        {isPracticeFiltered && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              onClick={() => setStageFilter("all")}
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition border shadow-xs",
                stageFilter === "all"
                  ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40"
                  : "bg-card border-border/80 text-muted-foreground hover:text-foreground hover:bg-raised"
              )}
            >
              All Stages ({filteredMatters.length})
            </button>
            {activeStages.map((s, idx) => {
              const active = stageFilter === s.key;
              const count = filteredMatters.filter(
                (m) => resolveStageColumnIndex(activeStages, (m as any).current_stage_key || m.stage) === idx
              ).length;
              return (
                <button
                  key={s.key}
                  onClick={() => setStageFilter(active ? "all" : s.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition border shadow-xs",
                    active
                      ? "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40"
                      : "bg-card border-border/80 text-muted-foreground hover:text-foreground hover:bg-raised"
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", s.color)} />
                  {s.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main View: Board View or Table View */}
      {view === "board" ? (
        <div className="pt-1 min-w-0 w-full max-w-full overflow-hidden flex-1 flex flex-col">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-xs">Loading board…</div>
          ) : activeStages.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-dashed border-border bg-card">
              <p className="text-sm font-semibold text-foreground">No stages configured for this practice yet.</p>
              <p className="text-xs text-muted-foreground mt-1 mb-4">Set up stages in Settings to see pipeline columns.</p>
              <Button onClick={() => navigate("/app/settings/practice")} variant="outline" size="sm">
                Configure Stages in Settings
              </Button>
            </div>
          ) : (
            <StageBoard
              stages={activeStages}
              matters={filteredMatters.map((m) => ({
                id: m.id,
                title: m.title,
                case_type: m.case_type as string,
                stage: (m as any).current_stage_key || m.stage,
                updated_at: m.updated_at,
                clients: (m as any).client || (m as any).clients,
                filing_number: (m as any).filing_number,
                metadata: (m as any).metadata,
                practice_key: canonicalPracticeParam || (m as any).practice_area?.key,
                assignedNames: (assignmentsByMatter.get(m.id) ?? [])
                  .map((a) => a.employees?.full_name || (a as any).employee?.full_name)
                  .filter(Boolean) as string[],
              }))}
              onMove={(id, to, from) => handleStageChange(id, to, from)}
            />
          )}
        </div>
      ) : (
        <Card className="border border-border/80 shadow-sm bg-card rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border/70 bg-raised/30 hover:bg-transparent">
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pl-6">MATTER</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">CLIENT</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">PRACTICE</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">STAGE</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 min-w-[130px]">PROGRESS</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">NEXT DEADLINE</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 text-center">ATTORNEY</TableHead>
                    <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pr-6 text-right">ACTIONS</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedMatters && paginatedMatters.length > 0 ? (
                    paginatedMatters.map((m) => {
                      const client = (m as any).client || (m as any).clients;
                      const clientName = client?.full_name || "Client";
                      const clientInitials = clientName
                        .split(" ")
                        .filter(Boolean)
                        .map((n: string) => n[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase() || "CL";

                      const mPracticeKey = (m as any).practice_key || (m as any).case_type;
                      const canonicalPK = normalizePracticeKey(mPracticeKey) || "immigration";
                      const practiceDef = CANONICAL_PRACTICES[canonicalPK];
                      const practiceLabel = practiceDef?.name || "General";
                      const practiceColor = practiceDef?.color || "#4F46E5";

                      const stageDef = activeStages.find(
                        (s) => s.key === m.stage || s.key === (m as any).current_stage_key
                      );
                      const stageLabel = stageDef?.label || (m as any).current_stage_key || m.stage;

                      // Task 16: No next deadline on closed matters
                      const isClosed = m.stage === "CLOSED" || (m as any).current_stage_key === "closed";
                      const dl = (m as any).metadata?.next_deadline || (m as any).next_deadline;
                      const dlReason = (m as any).metadata?.deadline_reason || (m as any).deadline_reason;
                      const deadlineStr = isClosed
                        ? "—"
                        : dl
                        ? format(new Date(dl), "MMM d, yyyy")
                        : "—";

                      const assigned = assignmentsByMatter.get(m.id) ?? [];
                      const primaryAttorney = assigned[0]?.employees || (assigned[0] as any)?.employee;
                      const attorneyName = primaryAttorney?.full_name || "Unassigned";
                      const attorneyInitials =
                        attorneyName === "Unassigned"
                          ? "—"
                          : attorneyName
                              .split(" ")
                              .filter(Boolean)
                              .map((n: string) => n[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase() || "—";
                      const progressPct = getStageProgress(
                        canonicalPK,
                        m.stage,
                        (m as any).current_stage_key
                      );

                      return (
                        <TableRow
                          key={m.id}
                          className="border-b border-border/50 hover:bg-raised/40 transition-colors cursor-pointer group"
                          onClick={() => navigate(`/app/matters/${m.id}`)}
                        >
                          <TableCell className="py-3.5 pl-6">
                            <div className="font-semibold text-sm text-foreground group-hover:text-amber-400 transition-colors">
                              {m.title}
                            </div>
                            <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                              {(m as any).filing_number || "—"}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="size-7 rounded-full text-white font-bold text-[11px] flex items-center justify-center shrink-0 shadow-xs bg-slate-600">
                                {clientInitials}
                              </div>
                              <span className="text-xs font-semibold text-foreground truncate max-w-[150px]">
                                {clientName}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span
                              className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs"
                              style={{
                                color: practiceColor,
                                borderColor: `${practiceColor}40`,
                                backgroundColor: `${practiceColor}15`,
                              }}
                            >
                              {practiceLabel}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs", stageColors[m.stage || "INTAKE"])}>
                              <span className="size-1.5 rounded-full shrink-0 bg-current" />
                              <span>{stageLabel}</span>
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5 min-w-[130px]">
                            <div className="flex items-center gap-2 w-full max-w-[130px]">
                              <div className="h-1.5 flex-1 bg-white/[0.08] rounded-full overflow-hidden border border-white/5">
                                <div
                                  className="h-full rounded-full shadow-xs"
                                  style={{
                                    backgroundColor: practiceColor,
                                    width: `${progressPct}%`,
                                  }}
                                />
                              </div>
                              <span className="text-[11px] font-mono font-bold text-muted-foreground w-8 text-right">
                                {progressPct}%
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
                              title={!isClosed && dlReason ? dlReason : undefined}
                            >
                              {!isClosed && dl && <span className="size-1.5 rounded-full bg-amber-400 shrink-0" />}
                              {deadlineStr}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5 text-center">
                            <div
                              className="inline-flex size-6 rounded-full bg-[#f59e0b] text-slate-950 font-extrabold text-[10px] items-center justify-center shadow-xs"
                              title={attorneyName}
                            >
                              {attorneyInitials}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs font-semibold gap-1.5 border-border hover:bg-amber-500/10 hover:text-amber-500 hover:border-amber-500/40"
                                onClick={() => navigate(`/app/matters/${m.id}`)}
                              >
                                <Eye className="size-3.5" />
                                View Matter
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-xs">
                        No matters found matching your search or filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <DataTablePagination
              currentPage={page}
              totalItems={filteredMatters.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="matters"
            />
          </CardContent>
        </Card>
      )}

      {/* View Matter Details Dialog */}
      <Dialog open={!!viewMatter} onOpenChange={(o) => !o && setViewMatter(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Matter Overview</DialogTitle>
          </DialogHeader>
          {viewMatter && (
            <div className="space-y-4 py-2">
              <div className="border-b pb-3">
                <h3 className="font-semibold text-lg">{viewMatter.title}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Client: {(viewMatter.client as any)?.full_name || (viewMatter.clients as any)?.full_name || "Unassigned"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-muted-foreground block text-xs">Stage</span>
                  <Badge className={stageColors[viewMatter.stage || "INTAKE"]}>
                    {matterStageLabels[viewMatter.stage as keyof typeof matterStageLabels] || viewMatter.stage}
                  </Badge>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Practice Area</span>
                  <span className="font-medium">
                    {caseTypeLabels[viewMatter.case_type as keyof typeof caseTypeLabels] || viewMatter.case_type}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Filing / Receipt #</span>
                  <span className="font-mono text-xs">{matterFormState.receipt_number || viewMatter.filing_number || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-xs">Last Updated</span>
                  <span className="text-xs">{viewMatter.updated_at ? format(new Date(viewMatter.updated_at), 'PPP') : "—"}</span>
                </div>
              </div>

              <form onSubmit={handleSaveMatterForm} className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3.5">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <FileText className="h-4 w-4 text-primary" />
                  Case Intake &amp; Filing Form
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">USCIS / Case Form</Label>
                    <Select
                      value={matterFormState.uscis_form_code}
                      onValueChange={(v) => setMatterFormState({ ...matterFormState, uscis_form_code: v })}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select form..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None / General</SelectItem>
                        {(uscisFormsData || []).map((f: any) => (
                          <SelectItem key={f.code} value={f.code}>
                            {f.code} - {f.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Receipt / Filing Number</Label>
                    <Input
                      className="h-8 text-xs"
                      placeholder="e.g. IOE-1234567890"
                      value={matterFormState.receipt_number}
                      onChange={(e) => setMatterFormState({ ...matterFormState, receipt_number: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Case Form Notes &amp; Key Facts</Label>
                  <Textarea
                    rows={2}
                    className="text-xs"
                    placeholder="Record filing deadlines, petition details, or case notes..."
                    value={matterFormState.case_notes}
                    onChange={(e) => setMatterFormState({ ...matterFormState, case_notes: e.target.value })}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={isSavingForm} className="btn-gold font-bold text-xs">
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                    {isSavingForm ? "Saving Form..." : "Save Case Form"}
                  </Button>
                </div>
              </form>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button variant="outline" onClick={() => setViewMatter(null)}>Close</Button>
                <Button 
                  onClick={() => {  
                    const m = viewMatter;
                    setViewMatter(null);
                    setEditMatter({
                      ...m,
                      filing_number: matterFormState.receipt_number || m.filing_number || "",
                      uscis_form_code: matterFormState.uscis_form_code || "none",
                      case_notes: matterFormState.case_notes || "",
                    });
                  }}
                  className="btn-gold font-bold text-xs"
                >
                  <Edit className="h-4 w-4 mr-2" />
                  Edit Matter
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Matter Dialog */}
      <Dialog open={!!editMatter} onOpenChange={(o) => !o && setEditMatter(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Matter Details</DialogTitle>
          </DialogHeader>
          {editMatter && (
            <form onSubmit={handleEditMatterSave} className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Title *</Label>
                <Input 
                  required
                  value={editMatter.title} 
                  onChange={(e) => setEditMatter({ ...editMatter, title: e.target.value })} 
                />
              </div>
              <div className="space-y-2">
                <Label>Stage</Label>
                <Select 
                  value={editMatter.stage} 
                  onValueChange={(v) => setEditMatter({ ...editMatter, stage: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {activeStages.map((s) => (
                      <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Filing / Receipt Number</Label>
                <Input 
                  placeholder="e.g. IOE-1234567890" 
                  value={editMatter.filing_number || ""} 
                  onChange={(e) => setEditMatter({ ...editMatter, filing_number: e.target.value })} 
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditMatter(null)}>Cancel</Button>
                <Button type="submit" disabled={updateMatter.isPending} className="btn-gold font-bold">
                  {updateMatter.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!assignOpen} onOpenChange={(o) => !o && setAssignOpen(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Manage Case Assignments</DialogTitle>
          </DialogHeader>
          {assignOpen && <AssignmentManager matterId={assignOpen} />}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
};

export default MattersPage;
