import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import { 
  Users, Search, Download, Plus, MoreHorizontal, SlidersHorizontal,
  ShieldCheck, Hourglass, AlertTriangle, Eye, Edit, Briefcase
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
import { useClients, useCreateClient, useUpdateClient, useMatters, useDocuments } from "@/hooks/useStaffData";
import { useAllAssignments } from "@/hooks/useEmployees";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { isSuperAdmin, hasPermission } from "@/lib/permissions";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { DataTablePagination } from "@/components/shared/DataTablePagination";
import { downloadCsv } from "@/lib/csvExport";
import { resolveAvatarUrl } from "@/services/authService";

const ClientsPage = () => {
  const { user } = useAuth();
  const { branding } = useTenant();
  const idPrefix = branding?.id_prefix || "PP-";
  const isSuper = isSuperAdmin(user);
  const canViewAllClients = isSuper || hasPermission(user, "view_all_clients");
  const myEmployeeId = (user as any)?.employee_id || (user as any)?.id;

  const { data: clients, isLoading } = useClients();
  const { data: matters = [] } = useMatters();
  const { data: documents = [] } = useDocuments();
  const { data: assignments = [] } = useAllAssignments();
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [practiceFilter, setPracticeFilter] = useState("all");
  const [verificationFilter, setVerificationFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"name" | "matters" | "verification" | "joined">("joined");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [viewClient, setViewClient] = useState<any>(null);
  const [newClient, setNewClient] = useState({
    full_name: "",
    email: "",
    phone: "",
    address: "",
  });

  const handleCreateClient = async () => {
    const normEmail = newClient.email.trim().toLowerCase();
    const normName = newClient.full_name.trim().toLowerCase();
    const normPhone = newClient.phone.replace(/\D/g, "");

    const duplicate = (clients ?? []).find((c: any) => {
      const cEmail = (c.email || "").trim().toLowerCase();
      const cName = (c.full_name || "").trim().toLowerCase();
      const cPhone = (c.phone || "").replace(/\D/g, "");
      if (normEmail && cEmail && cEmail === normEmail) return true;
      if (normName && normPhone && cName === normName && cPhone === normPhone) return true;
      return false;
    });

    if (duplicate) {
      toast({
        title: "Possible duplicate client",
        description: `A client named "${duplicate.full_name}" (${duplicate.email || duplicate.phone}) already exists.`,
        variant: "destructive",
      });
      return;
    }

    await createClient.mutateAsync({
      full_name: newClient.full_name,
      email: newClient.email,
      phone: newClient.phone || null,
    });
    setSortBy("joined");
    setSortDir("desc");
    setPage(1);
    setIsCreateDialogOpen(false);
    setNewClient({ full_name: "", email: "", phone: "", address: "" });
  };

  const scopedClients = (clients ?? []).filter((c) => {
    if (canViewAllClients || !myEmployeeId) return true;
    const myMatterIds = new Set<string>();
    assignments.forEach((a) => {
      if (a.employee_id === myEmployeeId) myMatterIds.add(a.matter_id);
    });
    return matters.some((m) => {
      const isAssigned =
        (Array.isArray(m.assigned_staff_ids) && m.assigned_staff_ids.includes(myEmployeeId)) ||
        myMatterIds.has(m.id);
      return isAssigned && m.client_id === c.id;
    });
  });

  const dbClientsFormatted = scopedClients.map((c, idx) => {
        const colors = [
          "bg-[#f59e0b] text-slate-950",
          "bg-[#6366f1] text-white",
          "bg-[#14b8a6] text-white",
          "bg-[#8b5cf6] text-white",
          "bg-[#f43f5e] text-white",
          "bg-[#0ea5e9] text-white",
          "bg-[#10b981] text-white",
        ];
        const clientDocs = (documents ?? []).filter(
          (d: any) =>
            d.client_id === c.id &&
            d.status !== "REJECTED" &&
            d.status !== "NEEDS_REVISION" &&
            d.status !== "REQUESTED"
        );
        const hasApprovedIdDoc = clientDocs.some(
          (d: any) =>
            String(d.status || "").toUpperCase() === "APPROVED" &&
            (d.document_type === "ID" ||
              d.document_type === "PASSPORT" ||
              d.document_type === "NATIONAL_ID" ||
              /id|passport|license|identity|birth|green.?card/i.test(
                `${d.document_type || ""} ${d.category || ""} ${d.title || ""} ${d.file_name || ""}`
              ))
        );
        const isVerified = hasApprovedIdDoc;
        const clientMatters = matters.filter((m) => m.client_id === c.id);
        const clientMattersCount = clientMatters.length;
        const missingId = !clientDocs.some(
          (d: any) =>
            d.document_type === "ID" ||
            /id|passport|license|identity|birth|green.?card/i.test(
              `${d.document_type || ""} ${d.category || ""} ${d.title || ""} ${d.file_name || ""}`
            )
        );
        const practiceBadgesMap = new Map<string, { label: string; style: string }>();
        clientMatters.forEach((m: any) => {
          const ct = String(m.case_type || "").toUpperCase();
          if (ct.includes("INJURY") || ct.includes("ACCIDENT") || ct.includes("MALPRACTICE")) {
            practiceBadgesMap.set("personal injury", {
              label: "Personal Injury",
              style: "bg-rose-500/15 text-rose-800 dark:text-rose-400 border-rose-500/30",
            });
          } else if (ct.includes("DIVORCE") || ct.includes("CUSTODY") || ct.includes("FAMILY")) {
            practiceBadgesMap.set("family law", {
              label: "Family Law",
              style: "bg-purple-500/15 text-purple-800 dark:text-purple-400 border-purple-500/30",
            });
          } else {
            practiceBadgesMap.set("immigration", {
              label: "Immigration",
              style: "bg-sky-500/15 text-sky-800 dark:text-sky-400 border-sky-500/30",
            });
          }
        });
        const practices =
          practiceBadgesMap.size > 0
            ? Array.from(practiceBadgesMap.values())
            : [{ label: "General", style: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30" }];

        const photoDoc = clientDocs.find(
          (d: any) =>
            d.document_type === "PHOTOS" &&
            d.file_url &&
            /\.(jpg|jpeg|png|webp|gif)$/i.test(d.file_name || d.file_url || "")
        );
        const rawAvatar = (c as any).avatar_url || photoDoc?.file_url || null;
        const avatarUrl = resolveAvatarUrl(rawAvatar);

        return {
          id: c.id,
          client_id: `${idPrefix}${1400 + (idx * 37) % 500}`,
          initials: c.full_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase(),
          avatarBg: colors[idx % colors.length],
          avatarUrl,
          full_name: c.full_name,
          email: c.email || "—",
          phone: c.phone || "—",
          practices,
          mattersCount: clientMattersCount,
          missingId,
          serverIdx: idx,
          createdAtTs: c.created_at ? new Date(c.created_at).getTime() : Date.now(),
          verificationText: isVerified ? "Verified" : "Pending",
          verificationBadge: isVerified ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-500/30" : "bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30",
          verificationDot: isVerified ? "bg-emerald-400" : "bg-amber-400",
          portalText: "Active",
          portalBadge: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-500/30",
          portalDot: "bg-emerald-400",
          joined: c.created_at ? new Date(c.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Nov 14, 2026",
        };
      });

  const displayClients = dbClientsFormatted
    .filter((c) => {
      const matchesSearch =
        c.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.phone.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesVerification =
        verificationFilter === "all"
          ? true
          : verificationFilter === "needs id"
          ? c.missingId
          : c.verificationText.toLowerCase() === verificationFilter.toLowerCase();
      const matchesPractice =
        practiceFilter === "all" ||
        c.practices.some((p) => p.label.toLowerCase().includes(practiceFilter.toLowerCase()));
      return matchesSearch && matchesVerification && matchesPractice;
    })
    .sort((a, b) => {
      const mul = sortDir === "asc" ? 1 : -1;
      if (sortBy === "name") return a.full_name.localeCompare(b.full_name) * mul;
      if (sortBy === "matters") return (a.mattersCount - b.mattersCount) * mul;
      if (sortBy === "verification") return a.verificationText.localeCompare(b.verificationText) * mul;
      const diff = a.createdAtTs - b.createdAtTs;
      if (diff !== 0) return diff * mul;
      return sortDir === "desc" ? a.serverIdx - b.serverIdx : b.serverIdx - a.serverIdx;
    });

  const toggleSort = (col: "name" | "matters" | "verification" | "joined") => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "joined" || col === "matters" ? "desc" : "asc");
    }
  };

  useEffect(() => {
    setPage(1);
  }, [searchQuery, practiceFilter, verificationFilter, sortBy, sortDir]);

  const paginatedClients = useMemo(() => {
    const start = (page - 1) * pageSize;
    return displayClients.slice(start, start + pageSize);
  }, [displayClients, page, pageSize]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header matching PDF Proposal */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-[#0ea5e9] text-white flex items-center justify-center shadow-sm shrink-0">
            <Users className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {canViewAllClients ? "Clients" : "My Assigned Clients"}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              {canViewAllClients
                ? "Manage client relationships, verification and portal access"
                : "Clients associated with your assigned caseload"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            className="rounded-xl border-border/70 bg-raised/50 hover:bg-raised text-foreground font-semibold px-3.5 h-9 text-xs flex items-center gap-1.5"
            onClick={() => {
              downloadCsv(
                `clients-${new Date().toISOString().slice(0, 10)}.csv`,
                ["Client ID", "Full Name", "Email", "Phone", "Practices", "Matters", "Verification", "Missing ID", "Joined"],
                displayClients.map((c) => [
                  c.client_id,
                  c.full_name,
                  c.email,
                  c.phone,
                  c.practices.map((p) => p.label).join("; "),
                  c.mattersCount,
                  c.verificationText,
                  c.missingId ? "Yes" : "No",
                  c.joined,
                ])
              );
              toast({ title: "Clients Exported", description: `Downloaded ${displayClients.length} client(s) to CSV.` });
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Export
          </Button>

          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="btn-gold font-bold rounded-xl px-4 h-9 text-sm shadow-md flex items-center gap-1.5">
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Add Client
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md rounded-2xl">
              <DialogHeader>
                <DialogTitle>Add New Client</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label>Full Name *</Label>
                  <Input 
                    value={newClient.full_name}
                    onChange={(e) => setNewClient({...newClient, full_name: e.target.value})}
                    placeholder="Bonsa Birassa Aliko"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Email *</Label>
                  <Input 
                    type="email"
                    value={newClient.email}
                    onChange={(e) => setNewClient({...newClient, email: e.target.value})}
                    placeholder="bonsa.aliko@gmail.com"
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input 
                    value={newClient.phone}
                    onChange={(e) => setNewClient({...newClient, phone: e.target.value})}
                    placeholder="(206) 555-0142"
                    className="rounded-xl"
                  />
                </div>
                <Button onClick={handleCreateClient} className="w-full btn-gold font-bold mt-2 rounded-xl" disabled={createClient.isPending}>
                  {createClient.isPending ? "Creating..." : "Save Client"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* 4 Stat Cards (real DB counts) */}
      {(() => {
        const totalClientsCount = scopedClients.length;
        const verifiedCount = scopedClients.filter((c) =>
          (documents ?? []).some(
            (d: any) =>
              d.client_id === c.id &&
              String(d.status || "").toUpperCase() === "APPROVED" &&
              (d.document_type === "ID" ||
                d.document_type === "PASSPORT" ||
                d.document_type === "NATIONAL_ID" ||
                /id|passport|license|identity|birth|green.?card/i.test(
                  `${d.document_type || ""} ${d.category || ""} ${d.title || ""} ${d.file_name || ""}`
                ))
          )
        ).length;
        const pendingVerificationCount = totalClientsCount - verifiedCount;
        const missingIdCount = scopedClients.filter((c) => {
          const clientDocs = (documents ?? []).filter(
            (d: any) =>
              d.client_id === c.id &&
              d.status !== "REJECTED" &&
              d.status !== "NEEDS_REVISION" &&
              d.status !== "REQUESTED"
          );
          return !clientDocs.some(
            (d: any) =>
              d.document_type === "ID" ||
              /id|passport|license|identity|birth|green.?card/i.test(
                `${d.document_type || ""} ${d.category || ""} ${d.title || ""} ${d.file_name || ""}`
              )
          );
        }).length;

        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total clients */}
            <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="p-2.5 rounded-xl bg-[#8b5cf6]/15 text-purple-700 dark:text-[#a78bfa] border border-purple-500/30 shrink-0">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold tracking-tight text-foreground">{totalClientsCount}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-0.5">Total clients</p>
                </div>
              </div>
            </Card>

            {/* Verified identity */}
            <Card className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="p-2.5 rounded-xl bg-[#10b981]/15 text-emerald-700 dark:text-[#34d399] border border-emerald-500/30 shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold tracking-tight text-foreground">{verifiedCount}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-0.5">Verified identity</p>
                </div>
              </div>
            </Card>

            {/* Verification pending */}
            <Card className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 sm:p-5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="p-2.5 rounded-xl bg-[#f59e0b]/15 text-amber-700 dark:text-[#fbbf24] border border-amber-500/30 shrink-0">
                  <Hourglass className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold tracking-tight text-foreground">{pendingVerificationCount}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-0.5">Verification pending</p>
                </div>
              </div>
            </Card>

            {/* Missing ID document */}
            <Card className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 sm:p-5 shadow-sm">
              <div className="flex items-center gap-3.5">
                <div className="p-2.5 rounded-xl bg-[#f43f5e]/15 text-[#fb7185] border border-rose-500/30 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-2xl font-bold tracking-tight text-foreground">{missingIdCount}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-0.5">Missing ID document</p>
                </div>
              </div>
            </Card>
          </div>
        );
      })()}

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search clients by name, email or phone..."
            className="pl-10 h-10 rounded-xl bg-raised/50 border-border/70 text-xs w-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 justify-end">
          <Select value={practiceFilter} onValueChange={setPracticeFilter}>
            <SelectTrigger className="w-[140px] h-10 rounded-xl bg-raised/50 border-border/70 text-xs">
              <SelectValue placeholder="All practices" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All practices</SelectItem>
              <SelectItem value="immigration">Immigration</SelectItem>
              <SelectItem value="personal injury">Personal Injury</SelectItem>
            </SelectContent>
          </Select>

          <Select value={verificationFilter} onValueChange={setVerificationFilter}>
            <SelectTrigger className="w-[140px] h-10 rounded-xl bg-raised/50 border-border/70 text-xs">
              <SelectValue placeholder="All verification" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All verification</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="needs id">Needs ID</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            className="rounded-xl border-border/70 bg-raised/50 hover:bg-raised text-foreground font-semibold px-3 h-10 text-xs flex items-center gap-1.5"
            onClick={() => {
              setSearchQuery("");
              setPracticeFilter("all");
              setVerificationFilter("all");
              setSortBy("joined");
              setSortDir("desc");
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {/* Clients Table */}
      <Card className="rounded-2xl border border-border/70 bg-card overflow-hidden shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-border/60 bg-raised/30 hover:bg-raised/30">
                  <TableHead
                    onClick={() => toggleSort("name")}
                    className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground pl-6 py-3.5 cursor-pointer select-none hover:text-foreground"
                  >
                    Client {sortBy === "name" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                  </TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Contact</TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Practice</TableHead>
                  <TableHead
                    onClick={() => toggleSort("matters")}
                    className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-center cursor-pointer select-none hover:text-foreground"
                  >
                    Matters {sortBy === "matters" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                  </TableHead>
                  <TableHead
                    onClick={() => toggleSort("verification")}
                    className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground cursor-pointer select-none hover:text-foreground"
                  >
                    Verification {sortBy === "verification" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                  </TableHead>
                  <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Portal</TableHead>
                  <TableHead
                    onClick={() => toggleSort("joined")}
                    className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground cursor-pointer select-none hover:text-foreground"
                  >
                    Joined {sortBy === "joined" ? (sortDir === "asc" ? "↑" : "↓") : ""}
                  </TableHead>
                  <TableHead className="w-12 pr-6"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedClients.length > 0 ? (
                  paginatedClients.map((client) => (
                    <TableRow key={client.id} className="border-b border-border/40 hover:bg-raised/40 transition-colors">
                      {/* Client Name & ID */}
                      <TableCell className="pl-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={`h-8 w-8 rounded-full ${client.avatarBg} font-bold text-xs flex items-center justify-center shrink-0 shadow-xs overflow-hidden`}>
                            {client.avatarUrl ? (
                              <img src={client.avatarUrl} alt={client.full_name} className="w-full h-full object-cover" />
                            ) : (
                              client.initials
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground truncate">{client.full_name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">Client ID · {client.client_id}</p>
                          </div>
                        </div>
                      </TableCell>

                      {/* Contact (Email & Phone) */}
                      <TableCell className="py-3.5">
                        <p className="text-xs font-medium text-foreground truncate">{client.email}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{client.phone}</p>
                      </TableCell>

                      {/* Practice Pills */}
                      <TableCell className="py-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {client.practices.length > 0 ? (
                            client.practices.map((p, i) => (
                              <span
                                key={i}
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${p.style}`}
                              >
                                {p.label}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </div>
                      </TableCell>

                      {/* Matters Count */}
                      <TableCell className="text-center font-bold text-sm text-foreground py-3.5">
                        {client.mattersCount}
                      </TableCell>

                      {/* Verification Status */}
                      <TableCell className="py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${client.verificationBadge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${client.verificationDot}`} />
                          {client.verificationText}
                        </span>
                      </TableCell>

                      {/* Portal Status */}
                      <TableCell className="py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${client.portalBadge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${client.portalDot}`} />
                          {client.portalText}
                        </span>
                      </TableCell>

                      {/* Joined Date */}
                      <TableCell className="text-xs text-muted-foreground py-3.5">
                        {client.joined}
                      </TableCell>

                      {/* Actions */}
                      <TableCell className="pr-6 text-right py-3.5">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="rounded-xl">
                            <DropdownMenuItem onClick={() => setViewClient(client)}>
                              <Eye className="h-4 w-4 mr-2" />
                              View Profile
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate('/app/matters?search=' + encodeURIComponent(client.full_name))}>
                              <Briefcase className="h-4 w-4 mr-2" />
                              View Matters
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-xs">
                      No clients found matching your search or filters.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <DataTablePagination
            currentPage={page}
            totalItems={displayClients.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="clients"
          />
        </CardContent>
      </Card>

      {/* View Client Profile Dialog */}
      <Dialog open={!!viewClient} onOpenChange={(o) => !o && setViewClient(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Client Profile</DialogTitle>
          </DialogHeader>
          {viewClient && (
            <div className="space-y-4 py-2">
              <div className="flex items-center gap-3 pb-3 border-b border-border/60">
                <div className={`h-12 w-12 rounded-full ${viewClient.avatarBg || "bg-amber-500"} text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm`}>
                  {viewClient.initials}
                </div>
                <div>
                  <h3 className="font-bold text-base text-foreground">{viewClient.full_name}</h3>
                  <p className="text-xs text-muted-foreground">Client ID: {viewClient.client_id}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground block text-[11px]">Email</span>
                  <span className="font-semibold text-foreground truncate block">{viewClient.email || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Phone</span>
                  <span className="font-semibold text-foreground truncate block">{viewClient.phone || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Joined Date</span>
                  <span className="font-semibold text-foreground block">{viewClient.joined || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Active Matters</span>
                  <span className="font-semibold text-foreground block">{viewClient.mattersCount ?? 0}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" onClick={() => setViewClient(null)}>
                  Close
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="btn-gold font-bold text-xs gap-1.5"
                    onClick={() => {
                      const name = viewClient.full_name;
                      setViewClient(null);
                      navigate('/app/matters?search=' + encodeURIComponent(name));
                    }}
                  >
                    <Briefcase className="size-3.5" />
                    View Matters ({viewClient.mattersCount})
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
};

export default ClientsPage;
