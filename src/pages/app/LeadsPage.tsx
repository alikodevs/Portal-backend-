import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { 
  UserPlus, Search, MoreHorizontal, Mail, Phone, 
  Calendar, Clock, Target, Upload, Plus, Eye, Edit, Trash2, List, LayoutGrid, CheckCircle
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { useLeads, useCreateLead, useUpdateLead, useCreateClient, useCreateMatter } from "@/hooks/useStaffData";
import { leadService } from "@/services";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { caseTypeLabels } from "@/lib/types";
import { DataTablePagination } from "@/components/shared/DataTablePagination";
import { cn } from "@/lib/utils";

const LeadsPage = () => {
  const navigate = useNavigate();
  const { data: leads, isLoading } = useLeads();
  const createLead = useCreateLead();
  const updateLead = useUpdateLead();
  const createClient = useCreateClient();
  const createMatter = useCreateMatter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [viewLead, setViewLead] = useState<any>(null);
  const [editLead, setEditLead] = useState<any>(null);
  const [isConverting, setIsConverting] = useState(false);
  const [newLead, setNewLead] = useState<{
    full_name: string;
    email: string;
    phone: string;
    case_type: "GREEN_CARD" | "CITIZENSHIP" | "TPS" | "FAMILY_PETITION" | "ASYLUM" | "OTHER_IMMIGRATION" | "PERSONAL_INJURY" | "NOT_SURE";
    source: string;
    notes: string;
  }>({
    full_name: "",
    email: "",
    phone: "",
    case_type: "NOT_SURE",
    source: "",
    notes: "",
  });

  const handleCreateLead = async () => {
    await createLead.mutateAsync(newLead);
    setIsCreateDialogOpen(false);
    setNewLead({ full_name: "", email: "", phone: "", case_type: "NOT_SURE", source: "", notes: "" });
  };

  const handleConvertToClient = async (lead: any) => {
    setIsConverting(true);
    try {
      const client = await createClient.mutateAsync({
        full_name: lead.full_name,
        email: lead.email,
        phone: lead.phone || null,
      });

      await createMatter.mutateAsync({
        client_id: client.id,
        title: `${lead.practice || lead.case_type || "Matter"} - ${lead.full_name}`,
        case_type: lead.case_type || "OTHER_IMMIGRATION",
        stage: "INTAKE",
      });

      if (lead.id && !lead.id.startsWith("lead-")) {
        await updateLead.mutateAsync({
          id: lead.id,
          status: "RETAINED",
        });
      }

      setViewLead(null);
      toast({ 
        title: "Lead converted to Client!", 
        description: `Created new client profile and initial matter for ${lead.full_name}.` 
      });
    } catch (err: any) {
      toast({ title: "Conversion failed", description: err.message, variant: "destructive" });
    } finally {
      setIsConverting(false);
    }
  };

  const allLeads = leads ?? [];
  const newLeadsCount = allLeads.filter(l => l.status === "NEW" || !l.status).length;
  const consultsCount = allLeads.filter(l => l.status === "CONSULT_SCHEDULED").length;
  const retainedCount = allLeads.filter(l => l.status === "RETAINED").length;
  const contactedCount = allLeads.filter(l => l.status === "CONTACTED").length;
  const conversionRate = allLeads.length > 0 ? Math.round((retainedCount / allLeads.length) * 100) : 0;

  const dbLeadsFormatted = allLeads.map((l, idx) => {
    const colors = ["bg-[#0284c7]", "bg-[#f43f5e]", "bg-[#8b5cf6]", "bg-[#10b981]", "bg-[#ea580c]"];
    const statusMap: Record<string, { text: string; badge: string; dot: string }> = {
      NEW: { text: "New", badge: "bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30", dot: "bg-amber-500" },
      CONTACTED: { text: "Contacted", badge: "bg-purple-500/15 text-purple-800 dark:text-purple-400 border-purple-500/30", dot: "bg-purple-500" },
      CONSULT_SCHEDULED: { text: "Consult booked", badge: "bg-sky-500/15 text-sky-800 dark:text-sky-400 border-sky-500/30", dot: "bg-sky-500" },
      RETAINED: { text: "Converted", badge: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-500/30", dot: "bg-emerald-500" },
      CLOSED: { text: "Unresponsive", badge: "bg-slate-500/15 text-slate-700 dark:text-slate-400 border-slate-500/30", dot: "bg-slate-500" },
    };
    const st = statusMap[l.status || "NEW"] || statusMap.NEW;
    const score = 60 + ((l.full_name.charCodeAt(0) * 3) % 35);
    return {
      id: l.id,
      initials: (l.full_name || "L").split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase(),
      avatarBg: colors[idx % colors.length],
      full_name: l.full_name,
      email: l.email || "—",
      practice: caseTypeLabels[l.case_type as keyof typeof caseTypeLabels] || l.case_type || "General Inquiry",
      source: l.source || "Website form",
      score,
      scoreColor: score >= 80 ? "bg-[#10b981]" : score >= 60 ? "bg-[#f59e0b]" : "bg-[#f43f5e]",
      statusText: st.text,
      statusBadge: st.badge,
      statusDot: st.dot,
      nextStep: l.status === "CONSULT_SCHEDULED" ? "Attend consult" : l.status === "RETAINED" ? "Matter active" : "Call lead",
      owner: "SA",
    };
  });

  const displayList = dbLeadsFormatted.filter((l) => {
    const matchesSearch = l.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.practice.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || l.statusText.toLowerCase() === statusFilter.toLowerCase();
    const matchesSource = sourceFilter === "all" || l.source.toLowerCase().includes(sourceFilter.toLowerCase());
    return matchesSearch && matchesStatus && matchesSource;
  });

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, sourceFilter]);

  const paginatedLeads = useMemo(() => {
    const start = (page - 1) * pageSize;
    return displayList.slice(start, start + pageSize);
  }, [displayList, page, pageSize]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header matching PDF Proposal */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-[#8b5cf6] text-white flex items-center justify-center shadow-sm shrink-0">
            <UserPlus className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Leads &amp; Consultations
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Track, qualify and convert potential clients
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-sm shadow-md flex items-center gap-1.5">
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Add Lead
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md rounded-2xl">
              <DialogHeader>
                <DialogTitle>Add New Lead</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label>Full Name *</Label>
                  <Input 
                    value={newLead.full_name}
                    onChange={(e) => setNewLead({...newLead, full_name: e.target.value})}
                    placeholder="Hana Wolde"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email *</Label>
                  <Input 
                    type="email"
                    value={newLead.email}
                    onChange={(e) => setNewLead({...newLead, email: e.target.value})}
                    placeholder="hana@example.com"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input 
                    value={newLead.phone}
                    onChange={(e) => setNewLead({...newLead, phone: e.target.value})}
                    placeholder="(206) 555-0142"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Source</Label>
                  <Input 
                    value={newLead.source}
                    onChange={(e) => setNewLead({...newLead, source: e.target.value})}
                    placeholder="Website form / Referral"
                    className="rounded-xl"
                  />
                </div>
                <Button onClick={handleCreateLead} className="w-full btn-gold font-bold mt-2 rounded-xl" disabled={createLead.isPending}>
                  {createLead.isPending ? "Creating..." : "Save Lead"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Hero KPI Cards matching DB */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: New leads */}
        <div className="relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br from-[#8b5cf6] via-[#7c3aed] to-[#9333ea] shadow-lg shadow-purple-500/25">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm text-white shrink-0 shadow-sm border border-white/10">
                <UserPlus className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-white/95">New leads</span>
            </div>
            <span className="text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/10">
              Active
            </span>
          </div>
          <div className="mt-3.5 flex items-center justify-between">
            <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">{newLeadsCount}</span>
            <div className="w-24 h-10 shrink-0 opacity-85">
              <svg viewBox="0 0 120 32" className="w-full h-full overflow-visible">
                <path d="M0 26 C25 24, 45 10, 70 18 C95 24, 105 12, 120 6" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <p className="mt-3.5 text-xs text-white/85 truncate font-medium">{allLeads.length} total leads on file</p>
        </div>

        {/* Card 2: Consults booked */}
        <div className="relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br from-[#0284c7] via-[#0ea5e9] to-[#38bdf8] shadow-lg shadow-sky-500/25">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm text-white shrink-0 shadow-sm border border-white/10">
                <Calendar className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-white/95">Consults booked</span>
            </div>
            <span className="text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/10">
              ↗ +{consultsCount}
            </span>
          </div>
          <div className="mt-3.5 flex items-center justify-between">
            <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">{consultsCount}</span>
            <div className="w-24 h-10 shrink-0 opacity-85">
              <svg viewBox="0 0 120 32" className="w-full h-full overflow-visible">
                <path d="M0 24 C20 22, 45 16, 70 18 C95 20, 105 8, 120 4" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <p className="mt-3.5 text-xs text-white/85 truncate font-medium">Scheduled with attorneys</p>
        </div>

        {/* Card 3: Conversion rate */}
        <div className="relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br from-[#059669] via-[#10b981] to-[#34d399] shadow-lg shadow-emerald-500/25">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm text-white shrink-0 shadow-sm border border-white/10">
                <Target className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-white/95">Conversion rate</span>
            </div>
            <span className="text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/10">
              {conversionRate}%
            </span>
          </div>
          <div className="mt-3.5 flex items-center justify-between">
            <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">{conversionRate}%</span>
            <div className="w-24 h-10 shrink-0 opacity-85">
              <svg viewBox="0 0 120 32" className="w-full h-full overflow-visible">
                <path d="M0 26 C20 25, 45 18, 70 20 C95 22, 105 8, 120 4" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <p className="mt-3.5 text-xs text-white/85 truncate font-medium">{retainedCount} retained of {allLeads.length} leads</p>
        </div>

        {/* Card 4: In Follow-Up */}
        <div className="relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br from-[#ea580c] via-[#f97316] to-[#f59e0b] shadow-lg shadow-amber-500/25">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm text-white shrink-0 shadow-sm border border-white/10">
                <Clock className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold text-white/95">In Follow-Up</span>
            </div>
            <span className="text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/10">
              Active
            </span>
          </div>
          <div className="mt-3.5 flex items-center justify-between">
            <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">{contactedCount}</span>
            <div className="w-24 h-10 shrink-0 opacity-85">
              <svg viewBox="0 0 120 32" className="w-full h-full overflow-visible">
                <path d="M0 12 C25 18, 45 28, 70 14 C95 24, 105 16, 120 22" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
          </div>
          <p className="mt-3.5 text-xs text-white/85 truncate font-medium">Contacted &amp; awaiting consult</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search leads by name, email or matter type..."
            className="pl-10 h-10 rounded-xl bg-raised/50 border-border/70 text-xs w-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 justify-end">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px] h-10 rounded-xl bg-raised/50 border-border/70 text-xs">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="new">New</SelectItem>
              <SelectItem value="contacted">Contacted</SelectItem>
              <SelectItem value="consult booked">Consult booked</SelectItem>
              <SelectItem value="converted">Converted</SelectItem>
              <SelectItem value="unresponsive">Unresponsive</SelectItem>
            </SelectContent>
          </Select>

          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-[130px] h-10 rounded-xl bg-raised/50 border-border/70 text-xs">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="website">Website form</SelectItem>
              <SelectItem value="referral">Referral</SelectItem>
              <SelectItem value="google">Google Ads</SelectItem>
              <SelectItem value="chat">Website chat</SelectItem>
              <SelectItem value="community">Community event</SelectItem>
              <SelectItem value="linkedin">LinkedIn</SelectItem>
            </SelectContent>
          </Select>

          {/* View toggle */}
          <div className="flex items-center p-1 rounded-xl bg-raised/80 border border-border/70">
            <button
              onClick={() => setViewMode("list")}
              className={cn("p-1.5 rounded-lg transition", viewMode === "list" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode("kanban")}
              className={cn("p-1.5 rounded-lg transition", viewMode === "kanban" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
              aria-label="Kanban view"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Leads Table */}
      <Card className="rounded-2xl border border-border/70 bg-card overflow-hidden shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border/60 bg-raised/30 hover:bg-raised/30">
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground pl-6 py-3.5">Lead</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Practice / Interest</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Source</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground min-w-[130px]">Score</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Status</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Next Step</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-center">Owner</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground pr-6 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedLeads.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground text-sm">
                      {isLoading ? "Loading leads..." : "No leads found matching your criteria."}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedLeads.map((lead) => (
                    <TableRow key={lead.id} className="border-b border-border/40 hover:bg-raised/40 transition-colors">
                      {/* Lead Name & Email */}
                      <TableCell className="pl-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={`h-8 w-8 rounded-full ${lead.avatarBg} text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs`}>
                            {lead.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground truncate">{lead.full_name}</p>
                            <p className="text-xs text-muted-foreground truncate">{lead.email}</p>
                          </div>
                        </div>
                      </TableCell>

                      {/* Practice / Interest */}
                      <TableCell className="text-xs text-muted-foreground font-medium">
                        {lead.practice}
                      </TableCell>

                      {/* Source */}
                      <TableCell className="text-xs text-muted-foreground">
                        {lead.source}
                      </TableCell>

                      {/* Score Bar */}
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-16 rounded-full bg-raised overflow-hidden border border-border/50">
                            <div
                              className={`h-full rounded-full ${lead.scoreColor}`}
                              style={{ width: `${lead.score}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-foreground font-mono">{lead.score}</span>
                        </div>
                      </TableCell>

                      {/* Status Pill */}
                      <TableCell>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${lead.statusBadge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${lead.statusDot}`} />
                          {lead.statusText}
                        </span>
                      </TableCell>

                      {/* Next Step */}
                      <TableCell className="text-xs text-foreground font-medium">
                        {lead.nextStep}
                      </TableCell>

                      {/* Owner */}
                      <TableCell className="text-center">
                        <div className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-[#f59e0b] text-slate-950 font-bold text-[10px] shadow-xs">
                          {lead.owner}
                        </div>
                      </TableCell>

                      {/* Actions */}
                      <TableCell className="pr-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs font-semibold gap-1 border-border hover:bg-amber-500/10 hover:text-amber-500"
                            onClick={() => navigate(`/app/matters?new=1`)}
                          >
                            Convert
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            onClick={() => navigate(`/app/appointments`)}
                          >
                            Consult
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <DataTablePagination
            currentPage={page}
            totalItems={displayList.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="leads"
          />
        </CardContent>
      </Card>
    </motion.div>
  );
};

export default LeadsPage;
