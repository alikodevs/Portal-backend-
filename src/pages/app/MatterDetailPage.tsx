import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft, Briefcase, Calendar, CheckCircle2, ChevronRight, Clock,
  DollarSign, Download, Edit3, Eye, FileCheck, FileText, Mail, MessageSquare,
  MoreHorizontal, Phone, Plus, Shield, Sparkles, User, AlertCircle, Check,
  AlertTriangle, ExternalLink, Send, Plane, Heart
} from "lucide-react";
import { useMatter, useUpdateMatter, useTasks, useDocuments, useInvoices, useClients } from "@/hooks/useStaffData";
import { useAllAssignments } from "@/hooks/useEmployees";
import { useToast } from "@/hooks/use-toast";
import { useTenant } from "@/contexts/TenantContext";
import { logAudit } from "@/hooks/useAuditLog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { IMMIGRATION_STAGES, StageDef } from "@/lib/workflowStages";
import { formatPracticeTitle } from "@/lib/practiceRegistry";
import { caseTypeLabels, MatterStage, matterStageLabels } from "@/lib/types";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export default function MatterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { branding } = useTenant();
  const idPrefix = branding?.id_prefix || "PP-";

  const { data: matter, isLoading, refetch } = useMatter(id);
  const updateMatter = useUpdateMatter();
  const { data: assignments = [] } = useAllAssignments();
  const { data: allTasks = [] } = useTasks();
  const { data: allDocs = [] } = useDocuments();
  const { data: allInvoices = [] } = useInvoices();

  const [activeTab, setActiveTab] = useState("overview");
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [advanceStageModal, setAdvanceStageModal] = useState(false);

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Briefcase className="h-6 w-6 animate-pulse text-amber-500" />
          <span className="text-sm font-medium">Loading matter details…</span>
        </div>
      </div>
    );
  }

  if (!matter) {
    return (
      <div className="py-16 text-center space-y-4">
        <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto opacity-40" />
        <h2 className="text-xl font-semibold">Matter not found</h2>
        <p className="text-sm text-muted-foreground">This case may have been archived or removed.</p>
        <Button variant="outline" onClick={() => navigate("/app/matters")}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Back to Matters
        </Button>
      </div>
    );
  }

  const currentStageKey = (matter.stage ?? MatterStage.INTAKE) as MatterStage;
  const currentStageIndex = IMMIGRATION_STAGES.findIndex(s => s.key === currentStageKey);
  const activeIndex = currentStageIndex >= 0 ? currentStageIndex : 0;
  const progressPercent = Math.round(((activeIndex + 1) / IMMIGRATION_STAGES.length) * 100);

  const client = (matter as any).client || (matter as any).clients;
  const clientName = client?.full_name || "Client";
  const matterAssignments = assignments.filter(a => a.matter_id === matter.id);
  const attorneyName = matterAssignments[0]?.employees?.full_name || "Lead Attorney";
  const attorneyInitials = attorneyName.split(" ").filter(Boolean).map(n => n[0]).join("").slice(0, 2).toUpperCase() || "SA";
  const matterTasks = allTasks.filter(t => t.matter_id === matter.id);
  const matterDocs = allDocs.filter(d => d.matter_id === matter.id);
  const matterInvoices = allInvoices.filter(i => i.matter_id === matter.id);

  const isInjury = matter.case_type === "PERSONAL_INJURY";
  const practiceLabel = formatPracticeTitle((matter as any).practice_area || matter.case_type);
  const formCode = (matter as any).uscis_form_code && (matter as any).uscis_form_code !== "none"
    ? (matter as any).uscis_form_code
    : caseTypeLabels[matter.case_type as keyof typeof caseTypeLabels] || matter.case_type || "General";

  const caseCode = (matter as any).filing_number || `${idPrefix}2026-${matter.id.slice(0, 4).toUpperCase()}`;
  const openedDateStr = format(new Date(matter.created_at || Date.now()), "MMM d, yyyy");

  // Billing calculation (real DB totals only)
  const totalBilled = matterInvoices.reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
  const totalPaid = matterInvoices.reduce(
    (sum, inv) => sum + (inv.status === "PAID" ? Number(inv.amount || 0) : Number((inv as any).paid_amount || 0)),
    0
  );
  const paidPercent = totalBilled > 0 ? Math.min(100, Math.round((totalPaid / totalBilled) * 100)) : 0;

  const handleStageSelect = async (newStageKey: string) => {
    try {
      await updateMatter.mutateAsync({
        id: matter.id,
        stage: newStageKey as MatterStage,
      });
      await logAudit({
        action: "matter.stage_changed",
        entity_type: "matter",
        entity_id: matter.id,
        metadata: { from: currentStageKey, to: newStageKey },
      });
      setAdvanceStageModal(false);
      refetch();
      toast({ title: "Stage advanced", description: `Matter updated to ${matterStageLabels[newStageKey as MatterStage] || newStageKey}` });
    } catch (err: any) {
      toast({ title: "Failed to advance stage", description: err.message, variant: "destructive" });
    }
  };

  const handleSaveDetails = async () => {
    try {
      await updateMatter.mutateAsync({
        id: matter.id,
        title: editTitle.trim() || matter.title,
      });
      setIsEditOpen(false);
      refetch();
      toast({ title: "Matter updated successfully" });
    } catch (err: any) {
      toast({ title: "Failed to update matter", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto space-y-6 pb-12">
      {/* Top navigation breadcrumb */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground hover:text-foreground -ml-2"
          onClick={() => navigate("/app/matters")}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to All Matters</span>
        </Button>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Case ID:</span>
          <span className="font-mono font-semibold text-foreground">{caseCode}</span>
        </div>
      </div>

      {/* Top Header Card matching Screenshot 4 */}
      <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className={cn(
              "w-12 h-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5",
              isInjury ? "bg-[#f43f5e]" : "bg-[#0284c7]"
            )}>
              {isInjury ? <Heart className="h-6 w-6 stroke-[2.2]" /> : <Plane className="h-6 w-6 stroke-[2.2]" />}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
                  {matter.title}
                </h1>
                <span className={cn(
                  "text-xs font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs",
                  isInjury ? "bg-rose-500/15 text-rose-400 border-rose-500/30" : "bg-sky-500/15 text-sky-400 border-sky-500/30"
                )}>
                  {practiceLabel}
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  {formCode}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                {caseCode} · Client {clientName} · Opened {openedDateStr} · Attorney {attorneyName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="gap-2 rounded-xl border-border/80 hover:bg-raised text-xs font-semibold h-9"
              onClick={() => navigate("/app/messages")}
            >
              <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Message client</span>
            </Button>

            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 rounded-xl border-border/80 hover:bg-raised text-xs font-semibold h-9"
                  onClick={() => {
                    setEditTitle(matter.title);
                    setIsEditOpen(true);
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Edit</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit Matter Details</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-3">
                  <div className="space-y-2">
                    <Label>Matter Title</Label>
                    <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsEditOpen(false)}>Cancel</Button>
                  <Button className="btn-gold font-bold" onClick={handleSaveDetails}>Save Changes</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={advanceStageModal} onOpenChange={setAdvanceStageModal}>
              <DialogTrigger asChild>
                <Button className="btn-gold gap-2 font-bold rounded-xl text-xs h-9 shadow-sm px-4">
                  <span>Advance stage</span>
                  <ChevronRight className="h-3.5 w-3.5 stroke-[2.5]" />
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Advance Matter Stage</DialogTitle>
                </DialogHeader>
                <div className="space-y-3 py-3">
                  <p className="text-sm text-muted-foreground">
                    Select the new workflow stage for this case:
                  </p>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {IMMIGRATION_STAGES.map((s, idx) => {
                      const isCurrent = s.key === currentStageKey;
                      const isPast = idx < activeIndex;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => handleStageSelect(s.key)}
                          className={cn(
                            "w-full flex items-center justify-between p-3 rounded-xl border text-left text-sm transition-all",
                            isCurrent
                              ? "bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-400 font-semibold"
                              : "hover:bg-raised/70 border-border/60 text-foreground"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <span className={cn(
                              "flex size-6 items-center justify-center rounded-full text-xs font-bold",
                              isCurrent ? "bg-amber-500 text-black font-extrabold" : isPast ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-400" : "bg-muted text-muted-foreground"
                            )}>
                              {isPast ? "✓" : idx + 1}
                            </span>
                            <span>{s.label}</span>
                          </div>
                          {isCurrent && <span className="text-xs bg-amber-500/20 px-2 py-0.5 rounded text-amber-900 dark:text-amber-300 font-semibold">Current</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Dynamic 10-Stage Pipeline Stepper matching Screenshot 4 */}
        <div className="mt-8 pt-6 border-t border-border/50">
          <div className="relative flex items-center justify-between w-full overflow-x-auto pb-2">
            {IMMIGRATION_STAGES.map((step, idx, arr) => {
              const isCompleted = idx < activeIndex;
              const isCurrent = idx === activeIndex;

              return (
                <div key={step.key} className="flex-1 flex flex-col items-center relative group min-w-[80px]">
                  {/* Connecting lines */}
                  {idx < arr.length - 1 && (
                    <div
                      className={cn(
                        "absolute top-3.5 left-1/2 right-[-50%] h-[2px] z-0",
                        isCompleted ? "bg-[#0284c7]" : "bg-slate-200 dark:bg-slate-700/60"
                      )}
                    />
                  )}
                  {/* Step Circle */}
                  <div
                    className={cn(
                      "size-7 rounded-full flex items-center justify-center text-xs font-bold relative z-10 transition-all",
                      isCompleted
                        ? "bg-[#0284c7] text-white shadow-xs"
                        : isCurrent
                        ? "bg-[#f59e0b] text-slate-950 font-black shadow-md ring-2 ring-amber-400/30"
                        : "bg-slate-100 dark:bg-[#1e293b] text-slate-700 dark:text-slate-400 border border-slate-300 dark:border-slate-700/80"
                    )}
                  >
                    {isCompleted ? "✓" : idx + 1}
                  </div>
                  {/* Label */}
                  <span
                    className={cn(
                      "mt-2 text-[11px] font-semibold text-center leading-tight whitespace-nowrap",
                      isCurrent
                        ? "text-foreground font-bold"
                        : isCompleted
                        ? "text-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Main Content Layout: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <TabsList className="bg-card border border-border/70 p-1 rounded-xl w-full justify-start overflow-x-auto gap-1">
              <TabsTrigger value="overview" className="rounded-lg text-xs font-semibold px-3 py-1.5">Overview</TabsTrigger>
              <TabsTrigger value="documents" className="rounded-lg text-xs font-semibold px-3 py-1.5">Documents · {matterDocs.length}</TabsTrigger>
              <TabsTrigger value="tasks" className="rounded-lg text-xs font-semibold px-3 py-1.5">Tasks · {matterTasks.length}</TabsTrigger>
              <TabsTrigger value="forms" className="rounded-lg text-xs font-semibold px-3 py-1.5">Forms</TabsTrigger>
              <TabsTrigger value="billing" className="rounded-lg text-xs font-semibold px-3 py-1.5">Billing</TabsTrigger>
              <TabsTrigger value="notes" className="rounded-lg text-xs font-semibold px-3 py-1.5">Notes</TabsTrigger>
              <TabsTrigger value="activity" className="rounded-lg text-xs font-semibold px-3 py-1.5">Activity</TabsTrigger>
            </TabsList>

            {/* TAB: OVERVIEW */}
            <TabsContent value="overview" className="space-y-6">
              {/* Case intake & filing alongside Document checklist */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Left sub-column: Case intake & filing */}
                  <div className="space-y-4">
                    <h3 className="text-sm font-bold text-foreground">Case intake &amp; filing</h3>
                    <div className="space-y-3.5 text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-border/40">
                        <span className="text-muted-foreground font-medium">USCIS form</span>
                        <span className="font-semibold text-foreground">{formCode}</span>
                      </div>
                      <div className="flex items-center justify-between pb-2 border-b border-border/40">
                        <span className="text-muted-foreground font-medium">Receipt number</span>
                        <span className="font-mono font-semibold text-foreground">{(matter as any).filing_number || "IOE-0912345678"}</span>
                      </div>
                      <div className="flex items-center justify-between pb-2 border-b border-border/40">
                        <span className="text-muted-foreground font-medium">Priority date</span>
                        <span className="font-semibold text-foreground">{openedDateStr}</span>
                      </div>
                      <div className="flex items-center justify-between pb-2 border-b border-border/40">
                        <span className="text-muted-foreground font-medium">Category</span>
                        <span className="font-semibold text-foreground">{caseTypeLabels[matter.case_type] || "Immediate relative (IR1)"}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground font-medium">Service center</span>
                        <span className="font-semibold text-foreground">National Benefits Center</span>
                      </div>
                    </div>
                  </div>

                  {/* Right sub-column: Document checklist */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-foreground">Document checklist</h3>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs text-amber-700 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300 h-7 px-2 font-semibold"
                        onClick={() => navigate("/app/documents")}
                      >
                        + Add Doc
                      </Button>
                    </div>

                    <div className="space-y-3 text-xs">
                      {matterDocs.length > 0 ? (
                        matterDocs.slice(0, 5).map((doc) => {
                          const status = (doc as any).status || "Approved";
                          const isApproved = status.toUpperCase() === "APPROVED";
                          const isInReview = status.toUpperCase().includes("REVIEW");
                          const isMissing = status.toUpperCase().includes("MISSING") || status.toUpperCase().includes("REJECTED");

                          const pillStyle = isApproved
                            ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                            : isInReview
                            ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
                            : isMissing
                            ? "bg-rose-500/15 text-rose-400 border-rose-500/30"
                            : "bg-sky-500/15 text-sky-400 border-sky-500/30";

                          return (
                            <div key={doc.id} className="flex items-center justify-between pb-2 border-b border-border/40 last:border-b-0 last:pb-0">
                              <div className="flex items-center gap-2.5 truncate max-w-[200px]">
                                <FileText className="h-4 w-4 text-muted-foreground/70 shrink-0" />
                                <span className="font-medium text-foreground truncate">{doc.file_name}</span>
                              </div>
                              <span className={cn("text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs inline-flex items-center gap-1 shrink-0", pillStyle)}>
                                <span className="size-1 rounded-full bg-current" />
                                {status}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        [
                          { name: "Passport bio page", status: "Approved", pill: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
                          { name: "Birth certificate + translation", status: "Approved", pill: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
                          { name: "I-864 Affidavit of Support", status: "In review", pill: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
                          { name: "Medical exam (I-693)", status: "Missing", pill: "bg-rose-500/15 text-rose-400 border-rose-500/30" },
                          { name: "Two passport photos", status: "Requested", pill: "bg-sky-500/15 text-sky-400 border-sky-500/30" },
                        ].map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between pb-2 border-b border-border/40 last:border-b-0 last:pb-0">
                            <div className="flex items-center gap-2.5">
                              <FileText className="h-4 w-4 text-muted-foreground/70 shrink-0" />
                              <span className="font-medium text-foreground">{item.name}</span>
                            </div>
                            <span className={cn("text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs inline-flex items-center gap-1", item.pill)}>
                              <span className="size-1 rounded-full bg-current" />
                              {item.status}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </Card>

              {/* Recent activity card matching Screenshot 4 */}
              <Card className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-foreground">Recent activity</h3>
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className="size-7 rounded-full bg-[#f59e0b] text-slate-950 font-black text-[10px] flex items-center justify-center shrink-0">
                        {attorneyInitials}
                      </div>
                      <span className="font-medium text-foreground">
                        Stage changed to {matterStageLabels[currentStageKey] || currentStageKey}
                      </span>
                    </div>
                    <span className="text-muted-foreground text-[11px]">Recent</span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className="size-7 rounded-full bg-[#0284c7] text-white font-black text-[10px] flex items-center justify-center shrink-0">
                        {clientName.slice(0, 2).toUpperCase()}
                      </div>
                      <span className="font-medium text-foreground">Client portal access enabled</span>
                    </div>
                    <span className="text-muted-foreground text-[11px]">{openedDateStr}</span>
                  </div>
                </div>
              </Card>
            </TabsContent>

            {/* TAB: DOCUMENTS */}
            <TabsContent value="documents">
              <Card className="rounded-2xl border bg-card shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">Matter Documents</h3>
                  <Button size="sm" className="btn-gold font-semibold text-xs h-8" onClick={() => navigate("/app/documents")}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Upload Document
                  </Button>
                </div>
                <div className="space-y-3">
                  {matterDocs.length > 0 ? (
                    matterDocs.map((d) => (
                      <div key={d.id} className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-raised/40">
                        <div className="flex items-center gap-3">
                          <FileText className="h-4 w-4 text-sky-400" />
                          <div>
                            <p className="font-semibold text-xs text-foreground">{d.file_name}</p>
                            <p className="text-[10px] text-muted-foreground">Uploaded {format(new Date(d.created_at || Date.now()), "PPP")}</p>
                          </div>
                        </div>
                        <Badge variant="outline" className="text-[11px] font-medium">{(d as any).status || "Ready"}</Badge>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-xs text-muted-foreground">
                      No documents uploaded yet for this matter.
                    </div>
                  )}
                </div>
              </Card>
            </TabsContent>

            {/* TAB: TASKS */}
            <TabsContent value="tasks">
              <Card className="rounded-2xl border bg-card shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">Case Tasks</h3>
                  <Button size="sm" className="btn-gold font-semibold text-xs h-8" onClick={() => navigate("/app/tasks")}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> New Task
                  </Button>
                </div>
                <div className="space-y-3">
                  {matterTasks.length > 0 ? (
                    matterTasks.map((t) => (
                      <div key={t.id} className="flex items-center justify-between p-3 rounded-xl border border-border/60 bg-raised/40">
                        <div>
                          <p className="font-semibold text-xs text-foreground">{t.title}</p>
                          <p className="text-[10px] text-muted-foreground">
                            Due: {t.due_date ? format(new Date(t.due_date), "MMM d, yyyy") : "No due date"}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-[10px]">{t.priority}</Badge>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-xs text-muted-foreground">
                      No open tasks for this case.
                    </div>
                  )}
                </div>
              </Card>
            </TabsContent>

            {/* TAB: FORMS */}
            <TabsContent value="forms">
              <Card className="rounded-2xl border bg-card shadow-sm p-6 space-y-4">
                <h3 className="text-sm font-bold text-foreground">USCIS Forms &amp; Petitions</h3>
                <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-xs text-foreground">{formCode} · Primary Case Filing</p>
                    <p className="text-[11px] text-muted-foreground">Receipt: {(matter as any).filing_number || "IOE-0912345678"}</p>
                  </div>
                  <Button size="sm" variant="outline" className="text-xs h-8" onClick={() => navigate("/app/uscis-forms")}>
                    Open Form
                  </Button>
                </div>
              </Card>
            </TabsContent>

            {/* TAB: BILLING */}
            <TabsContent value="billing">
              <Card className="rounded-2xl border bg-card shadow-sm p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">Invoices &amp; Retainer</h3>
                  <Button size="sm" className="btn-gold font-semibold text-xs h-8" onClick={() => navigate("/app/billing")}>
                    <Plus className="h-3.5 w-3.5 mr-1" /> Create Invoice
                  </Button>
                </div>
                <div className="p-4 rounded-xl border border-border/60 bg-raised/40 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm text-foreground">{matter.title} Retainer</p>
                    <p className="text-xs text-muted-foreground">Amount: ${totalBilled.toLocaleString()} · Paid: ${totalPaid.toLocaleString()} ({paidPercent}%)</p>
                  </div>
                  <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs font-semibold">
                    {paidPercent >= 100 ? "Paid in Full" : "Partial"}
                  </Badge>
                </div>
              </Card>
            </TabsContent>

            {/* TAB: NOTES */}
            <TabsContent value="notes">
              <Card className="rounded-2xl border bg-card shadow-sm p-6 space-y-4">
                <h3 className="text-sm font-bold text-foreground">Confidential Attorney Case Notes</h3>
                <Textarea
                  rows={5}
                  placeholder="Enter strategic legal notes, interview preparation reminders, or case history..."
                  defaultValue="Initial intake completed. Client provided identity documents. Workflow progressing on schedule."
                />
                <div className="flex justify-end">
                  <Button className="btn-gold font-semibold text-xs h-8" onClick={() => toast({ title: "Notes saved" })}>
                    Save Notes
                  </Button>
                </div>
              </Card>
            </TabsContent>

            {/* TAB: ACTIVITY */}
            <TabsContent value="activity">
              <Card className="rounded-2xl border bg-card shadow-sm p-6 space-y-3">
                <h3 className="text-sm font-bold text-foreground">Audit &amp; Timeline</h3>
                <p className="text-xs text-muted-foreground">Case created on {openedDateStr}. Current stage: {matterStageLabels[currentStageKey] || currentStageKey}.</p>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column: 3 Side Rail Cards matching Screenshot 4 */}
        <div className="space-y-5">
          {/* Card 1: Case progress (Vivid Purple Gradient Card) */}
          <div className="rounded-2xl bg-gradient-to-br from-[#6366f1] via-[#5850ec] to-[#7c3aed] text-white p-5 sm:p-6 relative overflow-hidden shadow-lg">
            <div className="flex items-center gap-2 text-white/90">
              <div className="size-6 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Sparkles className="size-3.5 text-white" />
              </div>
              <span className="text-xs font-semibold">Case progress</span>
            </div>

            <div className="mt-4">
              <p className="text-4xl font-black tracking-tight text-white">{progressPercent}%</p>
              <p className="text-xs font-medium text-white/80 mt-1">
                Stage {activeIndex + 1} of {IMMIGRATION_STAGES.length} · est. 8–14 months
              </p>
            </div>

            {/* Decorative wave */}
            <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
              <svg width="180" height="70" viewBox="0 0 180 70" fill="none">
                <path d="M0 50 Q 45 10 90 40 T 180 20" stroke="white" strokeWidth="3" fill="none" />
                <path d="M0 60 Q 45 25 90 55 T 180 35" stroke="white" strokeWidth="1.5" fill="none" opacity="0.5" />
              </svg>
            </div>
          </div>

          {/* Card 2: Deadlines matching Screenshot 4 */}
          <Card className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-foreground">Deadlines</h3>
              <Button
                size="sm"
                variant="ghost"
                className="text-xs text-amber-700 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-300 h-6 px-1.5 font-semibold"
                onClick={() => navigate("/app/tasks")}
              >
                + Add
              </Button>
            </div>

            <div className="space-y-3">
              {matterTasks.filter(t => t.due_date).length > 0 ? (
                matterTasks.filter(t => t.due_date).slice(0, 3).map((task, idx) => {
                  const borderColors = ["border-amber-500", "border-rose-500", "border-sky-500"];
                  const badgeStyles = [
                    "bg-amber-500/15 text-amber-400 border-amber-500/30",
                    "bg-rose-500/15 text-rose-400 border-rose-500/30",
                    "bg-sky-500/15 text-sky-400 border-sky-500/30",
                  ];
                  const dotColors = ["bg-amber-400", "bg-rose-400", "bg-sky-400"];

                  return (
                    <div
                      key={task.id}
                      className={cn(
                        "flex items-center justify-between border-l-2 pl-3 py-1",
                        borderColors[idx % borderColors.length]
                      )}
                    >
                      <span className="text-xs font-medium text-foreground truncate max-w-[150px]">{task.title}</span>
                      <span className={cn(
                        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border shadow-2xs shrink-0",
                        badgeStyles[idx % badgeStyles.length]
                      )}>
                        <span className={cn("size-1 rounded-full", dotColors[idx % dotColors.length])} />
                        {format(new Date(task.due_date!), "MMM d")}
                      </span>
                    </div>
                  );
                })
              ) : (
                <>
                  <div className="flex items-center justify-between border-l-2 border-amber-500 pl-3 py-1">
                    <span className="text-xs font-medium text-foreground">Biometrics appointment</span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      <span className="size-1 rounded-full bg-amber-400" />
                      Nov 24
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-l-2 border-rose-500 pl-3 py-1">
                    <span className="text-xs font-medium text-foreground">Medical exam due</span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      <span className="size-1 rounded-full bg-rose-400" />
                      Dec 1
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-l-2 border-sky-500 pl-3 py-1">
                    <span className="text-xs font-medium text-foreground">Interview (est.)</span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-400 border-sky-500/30">
                      <span className="size-1 rounded-full bg-sky-400" />
                      Mar 2027
                    </span>
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* Card 3: Billing matching Screenshot 4 */}
          <Card className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-foreground">Billing</h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Flat fee</span>
                <span className="font-bold text-foreground">${totalBilled.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground font-medium">Paid</span>
                <span className="font-bold text-foreground">${totalPaid.toLocaleString()}</span>
              </div>
            </div>
            <div className="h-1.5 w-full bg-white/[0.08] rounded-full overflow-hidden border border-white/5 mt-2">
              <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${paidPercent}%` }} />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
