import { useEffect, useMemo, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Activity, Car, Stethoscope, HardHat, Plus, Search, Briefcase, Calendar, UserCog, FileText, Save, Heart, DollarSign, Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LayoutGrid, List } from "lucide-react";
import { StageBoard } from "@/components/workflow/StageBoard";
import { INJURY_STAGES } from "@/lib/workflowStages";
import { logAudit } from "@/hooks/useAuditLog";
import { useMatters, useCreateMatter, useClients, useUpdateMatter } from "@/hooks/useStaffData";
import { useAllAssignments } from "@/hooks/useEmployees";
import { matterStageLabels, MatterStage } from "@/lib/types";
import { INJURY_CATEGORIES, InjuryCategoryKey } from "@/lib/injuryCategories";
import { isPersonalInjuryMatter } from "@/lib/practiceManagement";
import { DataTablePagination } from "@/components/shared";
import { format } from "date-fns";
import AssignmentManager from "@/components/staff/AssignmentManager";
import { useToast } from "@/hooks/use-toast";
import { httpClient, DEFAULT_TENANT_ID } from "@/services";

const slugToKey: Record<string, InjuryCategoryKey | "all"> = {
  auto: "AUTO_ACCIDENT",
  medical: "MEDICAL_MALPRACTICE",
  work: "WORK_INJURY",
  other: "OTHER_INJURY",
};

const categoryIcons: Record<InjuryCategoryKey, typeof Car> = {
  AUTO_ACCIDENT: Car,
  MEDICAL_MALPRACTICE: Stethoscope,
  WORK_INJURY: HardHat,
  OTHER_INJURY: Activity,
};

const stageColors: Record<string, string> = {
  INTAKE: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-400 dark:border-sky-500/30",
  CONSULT_DONE: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30",
  RETAINED: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30",
  DOCS_PENDING: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
  DOCS_COMPLETE: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-400 dark:border-teal-500/30",
  PREP: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-400 dark:border-indigo-500/30",
  REVIEW: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-400 dark:border-purple-500/30",
  FILED: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30",
  DECISION: "bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-400 dark:border-fuchsia-500/30",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30",
};

export default function InjuryCasesPage() {
  const navigate = useNavigate();
  const { category } = useParams<{ category?: string }>();
  const filterKey = (category && slugToKey[category]) || "all";

  const { data: matters, isLoading } = useMatters();
  const { data: assignments } = useAllAssignments();
  const { data: clients } = useClients();
  const createMatter = useCreateMatter();
  const updateMatter = useUpdateMatter();

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [view, setView] = useState<"board" | "table">("board");
  const [createOpen, setCreateOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState<string | null>(null);
  const [formMatter, setFormMatter] = useState<any | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [newMatter, setNewMatter] = useState<{
    title: string;
    client_id: string;
    injury_category: InjuryCategoryKey;
    stage: MatterStage;
    accident_date: string;
    location: string;
  }>({
    title: "",
    client_id: "",
    injury_category: filterKey === "all" ? "AUTO_ACCIDENT" : filterKey,
    stage: MatterStage.INTAKE,
    accident_date: "",
    location: "",
  });

  const [injuryForm, setInjuryForm] = useState({
    injury_category: "AUTO_ACCIDENT" as InjuryCategoryKey,
    accident_date: "",
    location: "",
    insurance_company: "",
    employer_name: "",
    medical_provider: "",
    injury_summary: "",
  });

  const { data: injuryDetail } = useQuery({
    queryKey: ["injury-detail", formMatter?.id],
    queryFn: () => httpClient.get<any>(`/intakes/injury/${formMatter.id}`),
    enabled: !!formMatter?.id,
  });

  useEffect(() => {
    if (!formMatter) return;
    setInjuryForm({
      injury_category: (injuryDetail?.injury_category as InjuryCategoryKey) || "AUTO_ACCIDENT",
      accident_date: injuryDetail?.accident_date ? String(injuryDetail.accident_date).slice(0, 10) : "",
      location: injuryDetail?.location || "",
      insurance_company: injuryDetail?.insurance_company || "",
      employer_name: injuryDetail?.employer_name || "",
      medical_provider: injuryDetail?.medical_provider || "",
      injury_summary: injuryDetail?.injury_summary || "",
    });
  }, [formMatter, injuryDetail]);

  const handleSaveInjuryForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formMatter?.id) return;
    setIsSavingForm(true);
    try {
      await httpClient.post(`/intakes/injury/${formMatter.id}`, {
        tenant_id: formMatter.tenant_id || DEFAULT_TENANT_ID,
        injury_category: injuryForm.injury_category,
        accident_date: injuryForm.accident_date || null,
        location: injuryForm.location.trim() || null,
        insurance_company: injuryForm.insurance_company.trim() || null,
        employer_name: injuryForm.employer_name.trim() || null,
        medical_provider: injuryForm.medical_provider.trim() || null,
        injury_summary: injuryForm.injury_summary.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["injury-detail", formMatter.id] });
      await queryClient.invalidateQueries({ queryKey: ["matters"] });
      toast({ title: "Injury case form saved", description: "Incident & medical details updated." });
      setFormMatter(null);
    } catch (err: any) {
      toast({ title: "Failed to save injury form", description: err?.message, variant: "destructive" });
    } finally {
      setIsSavingForm(false);
    }
  };

  const getInjuryCategory = (m: any): InjuryCategoryKey => {
    const explicit = String(
      m.injury_details?.injury_category || m.metadata?.injury_category || m.matter_type?.key || m.case_type || ""
    ).toUpperCase();
    if (explicit === "AUTO_ACCIDENT" || explicit.includes("AUTO") || explicit.includes("VEHICLE")) return "AUTO_ACCIDENT";
    if (explicit === "MEDICAL_MALPRACTICE" || explicit.includes("MEDICAL") || explicit.includes("MALPRACTICE")) return "MEDICAL_MALPRACTICE";
    if (explicit === "WORK_INJURY" || explicit.includes("WORK")) return "WORK_INJURY";
    if (explicit === "OTHER_INJURY") return "OTHER_INJURY";

    const t = String(m.title || "").toLowerCase();
    if (t.includes("auto") || t.includes("transit") || t.includes("car") || t.includes("truck") || t.includes("motorcycle") || t.includes("collision")) {
      return "AUTO_ACCIDENT";
    }
    if (t.includes("medical") || t.includes("surgical") || t.includes("malpractice")) {
      return "MEDICAL_MALPRACTICE";
    }
    if (t.includes("workplace") || t.includes("work")) {
      return "WORK_INJURY";
    }
    return "OTHER_INJURY";
  };

  // All personal-injury matters from live database (consistent with sidebar & dashboard)
  const injuryMatters = useMemo(() => {
    return (matters ?? []).filter((m) => isPersonalInjuryMatter(m));
  }, [matters]);

  const openInjuryMatters = useMemo(() => {
    return injuryMatters.filter((m) => m.stage !== "CLOSED" && (m as any).current_stage_key !== "closed");
  }, [injuryMatters]);

  const visibleOpenInjuryMatters = useMemo(() => {
    if (filterKey === "all") return openInjuryMatters;
    return openInjuryMatters.filter((m) => getInjuryCategory(m) === filterKey);
  }, [openInjuryMatters, filterKey]);

  const inTreatmentCount = useMemo(() => {
    return visibleOpenInjuryMatters.filter((m) => {
      const stageStr = (m.stage || "").toLowerCase();
      const stageKey = ((m as any).current_stage_key || "").toLowerCase();
      return (
        stageStr.includes("treatment") ||
        stageStr.includes("medical") ||
        stageKey === "treatment" ||
        Boolean((m as any).metadata?.in_treatment)
      );
    }).length;
  }, [visibleOpenInjuryMatters]);

  const settlementPipelineDisplay = useMemo(() => {
    const total = visibleOpenInjuryMatters.reduce((sum, m) => {
      const val = Number(
        (m as any).metadata?.settlement_target ||
        (m as any).metadata?.settlement_amount ||
        (m as any).settlement_amount ||
        0
      );
      return sum + (isNaN(val) ? 0 : val);
    }, 0);

    if (total <= 0) return "—";
    if (total >= 1000000) return `$${(total / 1000000).toFixed(1)}M`;
    if (total >= 1000) return `$${Math.round(total / 1000)}K`;
    return `$${total.toLocaleString()}`;
  }, [visibleOpenInjuryMatters]);

  const nearestStatuteDisplay = useMemo(() => {
    const dates = visibleOpenInjuryMatters
      .map((m) => (m as any).metadata?.statute_of_limitations_date || (m as any).statute_of_limitations_date || m.next_deadline)
      .filter(Boolean)
      .map((d) => new Date(d))
      .filter((d) => !isNaN(d.getTime()) && d.getTime() > Date.now() - 86400000)
      .sort((a, b) => a.getTime() - b.getTime());

    if (dates.length === 0) return "—";
    return format(dates[0], "MMM d");
  }, [visibleOpenInjuryMatters]);

  const autoCount = useMemo(
    () => openInjuryMatters.filter((m) => getInjuryCategory(m) === "AUTO_ACCIDENT").length,
    [openInjuryMatters]
  );

  const medCount = useMemo(
    () => openInjuryMatters.filter((m) => getInjuryCategory(m) === "MEDICAL_MALPRACTICE").length,
    [openInjuryMatters]
  );

  const workCount = useMemo(
    () => openInjuryMatters.filter((m) => getInjuryCategory(m) === "WORK_INJURY").length,
    [openInjuryMatters]
  );

  const otherCount = useMemo(
    () => openInjuryMatters.filter((m) => getInjuryCategory(m) === "OTHER_INJURY").length,
    [openInjuryMatters]
  );

  const filtered = useMemo(() => {
    return injuryMatters.filter((m) => {
      const matchSearch =
        !search ||
        m.title.toLowerCase().includes(search.toLowerCase()) ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ((m as any).client ?? (m as any).clients)?.full_name?.toLowerCase().includes(search.toLowerCase());
      const matchStage = stageFilter === "all" || m.stage === stageFilter;
      const matchCat = filterKey === "all" || getInjuryCategory(m) === filterKey;
      return matchSearch && matchStage && matchCat;
    });
  }, [injuryMatters, search, stageFilter, filterKey]);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setPage(1);
  }, [search, stageFilter, filterKey]);

  const paginatedInjuryMatters = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const assignmentsByMatter = useMemo(() => {
    const map = new Map<string, typeof assignments>();
    (assignments ?? []).forEach((a) => {
      const arr = map.get(a.matter_id) ?? [];
      arr.push(a);
      map.set(a.matter_id, arr);
    });
    return map;
  }, [assignments]);

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!newMatter.title.trim()) return;
    const cat = INJURY_CATEGORIES[newMatter.injury_category];
    let solDate: string | null = null;
    let deadlineReason: string | null = null;
    if (newMatter.accident_date) {
      const d = new Date(newMatter.accident_date);
      d.setFullYear(d.getFullYear() + 3);
      solDate = d.toISOString().slice(0, 10);
      deadlineReason = "3 years from accident date (Washington RCW 4.16.080(2))";
    }

    const created = await createMatter.mutateAsync({
      title: `[${cat.shortLabel}] ${newMatter.title.trim()}`,
      case_type: "PERSONAL_INJURY",
      practice_key: "personal_injury",
      stage: newMatter.stage || "INTAKE",
      client_id: newMatter.client_id || null,
      metadata: {
        statute_of_limitations_date: solDate,
        deadline_reason: deadlineReason,
        injury_category: newMatter.injury_category,
        accident_date: newMatter.accident_date || null,
        location: newMatter.location.trim() || null,
      },
    } as any);
    if (created?.id) {
      await httpClient.post(`/intakes/injury/${created.id}`, {
        tenant_id: created.tenant_id || DEFAULT_TENANT_ID,
        injury_category: newMatter.injury_category,
        accident_date: newMatter.accident_date || null,
        location: newMatter.location.trim() || null,
      });
      await logAudit({
        action: "matter.created",
        entity_type: "matter",
        entity_id: created.id,
        metadata: { title: created.title, injury_category: newMatter.injury_category },
      });
    }
    setCreateOpen(false);
    setNewMatter({
      title: "",
      client_id: "",
      injury_category: filterKey === "all" ? "AUTO_ACCIDENT" : filterKey,
      stage: MatterStage.INTAKE,
      accident_date: "",
      location: "",
    });
  };

  const handleStageMove = async (id: string, to: string, from: string | null) => {
    await updateMatter.mutateAsync({ id, stage: to as MatterStage });
    await logAudit({
      action: "matter.stage_changed",
      entity_type: "matter",
      entity_id: id,
      metadata: { from, to, workflow: "injury" },
    });
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 min-w-0 w-full max-w-full overflow-hidden">
      {/* Header matching Screenshot 8 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="size-11 rounded-2xl bg-gradient-to-br from-[#f43f5e] to-[#e11d48] text-white flex items-center justify-center shadow-md shrink-0">
            <Activity className="size-5.5 stroke-[2.3]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Personal Injury Cases</h1>
            <p className="text-sm text-muted-foreground">Car, truck, motorcycle, pedestrian, medical, workplace and premises cases</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center p-1 rounded-xl bg-card border border-border shadow-xs">
            <button
              onClick={() => setView("board")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                view === "board"
                  ? "bg-raised text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LayoutGrid className="size-3.5" />
              Board
            </button>
            <button
              onClick={() => setView("table")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                view === "table"
                  ? "bg-raised text-foreground shadow-xs font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <List className="size-3.5" />
              List
            </button>
          </div>

          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button className="btn-gold font-semibold shadow-sm rounded-xl px-4 py-2 text-sm flex items-center gap-1.5">
                <Plus className="h-4 w-4 stroke-[2.5]" />
                New Injury Case
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>New Injury Case</DialogTitle></DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4 py-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Injury category *</Label>
                    <Select
                      value={newMatter.injury_category}
                      onValueChange={(v) => setNewMatter({ ...newMatter, injury_category: v as InjuryCategoryKey })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.values(INJURY_CATEGORIES).map((c) => (
                          <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Initial stage</Label>
                    <Select
                      value={newMatter.stage}
                      onValueChange={(v) => setNewMatter({ ...newMatter, stage: v as MatterStage })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {INJURY_STAGES.map((s) => (
                          <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Case title *</Label>
                  <Input
                    required
                    value={newMatter.title}
                    onChange={(e) => setNewMatter({ ...newMatter, title: e.target.value })}
                    placeholder="e.g. Highway rear-end collision — J. Doe"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Client</Label>
                  <Select value={newMatter.client_id} onValueChange={(v) => setNewMatter({ ...newMatter, client_id: v })}>
                    <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
                    <SelectContent>
                      {clients?.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Incident / Accident Date</Label>
                    <Input
                      type="date"
                      value={newMatter.accident_date}
                      onChange={(e) => setNewMatter({ ...newMatter, accident_date: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Incident Location</Label>
                    <Input
                      placeholder="City / Intersection / Workplace"
                      value={newMatter.location}
                      onChange={(e) => setNewMatter({ ...newMatter, location: e.target.value })}
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full btn-gold" disabled={!newMatter.title.trim() || createMatter.isPending}>
                  {createMatter.isPending ? "Creating..." : "Create case"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Proposal Page 18 / Screenshot 8: Category sub-type filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        <CategoryTab to="/app/injury" active={filterKey === "all"} label={`All ${openInjuryMatters.length}`} />
        <CategoryTab 
          to="/app/injury/auto" 
          active={filterKey === "AUTO_ACCIDENT"} 
          label={`Auto ${autoCount}`} 
          icon={Car} 
        />
        <CategoryTab 
          to="/app/injury/medical" 
          active={filterKey === "MEDICAL_MALPRACTICE"} 
          label={`Medical ${medCount}`} 
          icon={Stethoscope} 
        />
        <CategoryTab 
          to="/app/injury/work" 
          active={filterKey === "WORK_INJURY"} 
          label={`Work ${workCount}`} 
          icon={HardHat} 
        />
        <CategoryTab 
          to="/app/injury/other" 
          active={filterKey === "OTHER_INJURY"} 
          label={`Other ${otherCount}`} 
          icon={Activity} 
        />
      </div>

      {/* 4 Vivid KPI Cards for Personal Injury matching Screenshot 8 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-rose-500/25 bg-card/90 p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0 border border-rose-500/30">
              <Briefcase className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                {visibleOpenInjuryMatters.length}
              </p>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Open injury cases</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-amber-500/25 bg-card/90 p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0 border border-amber-500/30">
              <Activity className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">{inTreatmentCount}</p>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Clients in treatment</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-emerald-500/25 bg-card/90 p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0 border border-emerald-500/30">
              <DollarSign className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">{settlementPipelineDisplay}</p>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Est. settlement pipeline</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-sky-500/25 bg-card/90 p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0 border border-sky-500/30">
              <Calendar className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">{nearestStatuteDisplay}</p>
              <p className="text-xs font-semibold text-muted-foreground mt-0.5">Nearest statute deadline</p>
            </div>
          </div>
        </Card>
      </div>

      {view === "board" ? (
        <div className="pt-1 min-w-0 w-full max-w-full overflow-hidden">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-xs">Loading board…</div>
          ) : (
            <StageBoard
              stages={INJURY_STAGES}
              matters={filtered.map((m) => ({
                id: m.id,
                title: m.title,
                case_type: m.case_type as string,
                stage: m.stage,
                current_stage_key: (m as any).current_stage_key,
                updated_at: m.updated_at,
                clients: (m as any).client ?? (m as any).clients,
                assignedNames: (assignmentsByMatter.get(m.id) ?? [])
                  .map((a) => a.employees?.full_name)
                  .filter(Boolean) as string[],
              }))}
              onMove={handleStageMove}
            />
          )}
        </div>
      ) : (
        <Card className="border border-border/80 shadow-sm bg-card rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-border/70 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search cases..." className="pl-10 h-9 rounded-xl" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={stageFilter} onValueChange={setStageFilter}>
              <SelectTrigger className="w-full sm:w-[180px] h-9 rounded-xl"><SelectValue placeholder="All stages" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stages</SelectItem>
                {Object.entries(matterStageLabels).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground">Loading…</div>
            ) : !filtered.length ? (
              <div className="p-12 text-center text-muted-foreground">
                <Briefcase className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No injury cases yet in this category.</p>
              </div>
            ) : (
              <>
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
                    {paginatedInjuryMatters.map((m) => {
                      const client = (m as any).client || (m as any).clients;
                      const clientName = client?.full_name || "Client";
                      const clientInitials = clientName
                        .split(" ")
                        .filter(Boolean)
                        .map((n: string) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase() || "CL";
                      const clientColors = ["bg-rose-500", "bg-amber-500", "bg-indigo-500", "bg-emerald-500", "bg-purple-500", "bg-sky-500"];
                      const clientColor = clientColors[Math.abs(m.id.charCodeAt(0)) % clientColors.length];

                      const stageKey = ((m as any).current_stage_key || m.stage || "intake_sol") as string;
                      const stageIdx = INJURY_STAGES.findIndex(
                        (s) => s.key.toLowerCase() === stageKey.toLowerCase() || s.label.toLowerCase() === stageKey.toLowerCase()
                      );
                      const progress = stageIdx >= 0 ? Math.min(100, Math.round(((stageIdx + 1) / INJURY_STAGES.length) * 100)) : 15;
                      const stageLabel = INJURY_STAGES[stageIdx]?.label || matterStageLabels[stageKey as MatterStage] || m.stage || "Intake";
                      const stagePill = stageColors[stageKey] || "bg-rose-500/15 text-rose-400 border-rose-500/30";

                      const code = (m as any).filing_number || `PI-2026-${m.id.slice(0, 4).toUpperCase()}`;
                      const assigned = assignmentsByMatter.get(m.id);
                      const attorneyName = assigned?.[0]?.employees?.full_name || "Lead Attorney";
                      const attorneyInitials = attorneyName
                        .split(" ")
                        .filter(Boolean)
                        .map((n: string) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase() || "SA";

                      const isClosed = m.stage === "CLOSED" || (m as any).current_stage_key === "closed";
                      const deadlineStr = isClosed
                        ? "—"
                        : m.next_deadline
                        ? format(new Date(m.next_deadline), "MMM d")
                        : (m as any).metadata?.statute_of_limitations_date
                        ? format(new Date((m as any).metadata.statute_of_limitations_date), "MMM d")
                        : "—";

                      return (
                        <TableRow
                          key={m.id}
                          className="border-b border-border/50 hover:bg-raised/40 transition-colors cursor-pointer group"
                          onClick={() => navigate(`/app/matters/${m.id}`)}
                        >
                          <TableCell className="py-3.5 pl-6">
                            <Link to={`/app/matters/${m.id}`} className="font-semibold text-sm text-foreground group-hover:text-amber-400 transition-colors block">
                              {m.title}
                            </Link>
                            <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                              {code}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className={cn("size-7 rounded-full text-white font-bold text-[11px] flex items-center justify-center shrink-0 shadow-xs", clientColor)}>
                                {clientInitials}
                              </div>
                              <span className="text-sm font-medium text-foreground">{clientName}</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                              Personal Injury
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border", stagePill)}>
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                              {stageLabel}
                            </span>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <div className="flex items-center gap-2 max-w-[140px]">
                              <div className="h-1.5 flex-1 bg-white/[0.12] rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#6366f1] to-[#818cf8]"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <span className="text-xs font-mono font-bold text-muted-foreground">{progress}%</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 text-xs text-muted-foreground">
                            <div
                              className="flex items-center gap-1.5"
                              title={deadlineStr !== "—" ? ((m as any).metadata?.deadline_reason || "3 years from accident date (Washington RCW 4.16.080(2))") : "No active deadline"}
                            >
                              <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" />
                              <span className={deadlineStr !== "—" ? "cursor-help underline decoration-dotted underline-offset-2" : ""}>
                                {deadlineStr}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 text-center">
                            <div className="inline-flex size-6 rounded-full bg-[#f59e0b] text-slate-950 font-black text-[10px] items-center justify-center shadow-xs" title={attorneyName}>
                              {attorneyInitials}
                            </div>
                          </TableCell>
                          <TableCell className="py-3.5 pr-6 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate(`/app/matters/${m.id}`)}
                                className="h-7 px-2.5 text-xs font-semibold gap-1.5 border-border hover:bg-amber-500/10 hover:text-amber-500 hover:border-amber-500/40"
                              >
                                <Eye className="size-3.5" />
                                View Case
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setAssignOpen(m.id)}
                                title="Assign team members"
                                className="h-7 px-2 text-xs"
                              >
                                <UserCog className="h-3 w-3 mr-1" />
                                Team
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
                <div className="p-4 border-t border-border/70">
                  <DataTablePagination
                    currentPage={page}
                    totalItems={filtered.length}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    itemLabel="cases"
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Incident details dialog */}
      <Dialog open={!!formMatter} onOpenChange={(o) => !o && setFormMatter(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Personal Injury Intake Form — {formMatter?.title}</DialogTitle>
          </DialogHeader>
          {formMatter && (
            <form onSubmit={handleSaveInjuryForm} className="space-y-4 py-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Incident Category</Label>
                  <Select
                    value={injuryForm.injury_category}
                    onValueChange={(v) => setInjuryForm({ ...injuryForm, injury_category: v as InjuryCategoryKey })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.values(INJURY_CATEGORIES).map((c) => (
                        <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Date of Injury / Incident</Label>
                  <Input
                    type="date"
                    value={injuryForm.accident_date}
                    onChange={(e) => setInjuryForm({ ...injuryForm, accident_date: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Location / Scene</Label>
                <Input
                  placeholder="Street / City / Intersection / Facility"
                  value={injuryForm.location}
                  onChange={(e) => setInjuryForm({ ...injuryForm, location: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Adverse Party Insurance Carrier</Label>
                  <Input
                    placeholder="e.g. State Farm, Geico"
                    value={injuryForm.insurance_company}
                    onChange={(e) => setInjuryForm({ ...injuryForm, insurance_company: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Employer Name (if work-related)</Label>
                  <Input
                    placeholder="Employer name"
                    value={injuryForm.employer_name}
                    onChange={(e) => setInjuryForm({ ...injuryForm, employer_name: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Treating Medical Provider(s)</Label>
                <Input
                  placeholder="e.g. Harborview Medical Center, Swedish Ortho"
                  value={injuryForm.medical_provider}
                  onChange={(e) => setInjuryForm({ ...injuryForm, medical_provider: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Injury Summary &amp; Treatment Status</Label>
                <Textarea
                  rows={3}
                  placeholder="Describe injuries, ongoing physical therapy, surgery recommendations, or prognosis..."
                  value={injuryForm.injury_summary}
                  onChange={(e) => setInjuryForm({ ...injuryForm, injury_summary: e.target.value })}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setFormMatter(null)}>
                  Cancel
                </Button>
                <Button type="submit" className="btn-gold font-bold" disabled={isSavingForm}>
                  <Save className="h-4 w-4 mr-1.5" />
                  {isSavingForm ? "Saving..." : "Save Injury Form"}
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
}

function CategoryTab({
  to,
  active,
  label,
  icon: Icon,
}: {
  to: string;
  active: boolean;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs",
        active
          ? "bg-[#f43f5e] border border-[#f43f5e] text-white font-bold shadow-sm shadow-rose-500/20"
          : "bg-card/80 border border-border/70 text-muted-foreground hover:text-foreground hover:bg-raised/50"
      )}
    >
      {Icon && <Icon className="size-3.5 text-muted-foreground" />}
      {label}
    </Link>
  );
}
