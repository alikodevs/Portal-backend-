import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Shield, Search, Download, Clock, Edit3, Trash2, LogIn, ChevronDown, CheckCircle2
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuditLogs } from "@/hooks/useAuditLog";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { DataTablePagination } from "@/components/shared";
import { downloadCsv } from "@/lib/csvExport";

export default function AuditLogsPage() {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");
  const [userFilter, setUserFilter] = useState("all");
  const [timeframe, setTimeframe] = useState("7d");

  const { data: auditLogs = [], isLoading } = useAuditLogs();

  // Dynamic calculations for KPI summary cards
  const now = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(now.getDate() - 7);

  const logs = Array.isArray(auditLogs) ? auditLogs : (auditLogs as any).data || [];

  const uniqueActors = useMemo(() => {
    const names = new Set<string>();
    logs.forEach((l: any) => {
      const name = l.actor_name || l.metadata?.user_name || l.user_name || l.metadata?.user_email;
      if (name) names.add(String(name));
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [logs]);

  const filteredLogs = logs.filter((log: any) => {
    const userName = log.actor_name || log.metadata?.user_name || log.user_name || log.metadata?.user_email || "System";
    const details =
      log.metadata?.details ||
      (log.metadata?.practice_name && log.metadata?.after && typeof log.metadata.after.enabled === "boolean"
        ? `${log.metadata.practice_name}: ${log.metadata.before?.enabled ? "on" : "off"} → ${log.metadata.after.enabled ? "on" : "off"}`
        : null) ||
      log.metadata?.title ||
      log.details ||
      log.action ||
      "";
    const entity = log.entity_type || log.resource_type || "general";
    const action = log.action || "Update";
    const ip = log.ip_address || log.metadata?.ip || "—";

    let matchesTimeframe = true;
    if (timeframe !== "all" && log.created_at) {
      const logTime = new Date(log.created_at).getTime();
      const cutoff = new Date();
      if (timeframe === "today") {
        cutoff.setHours(0, 0, 0, 0);
      } else if (timeframe === "7d") {
        cutoff.setDate(cutoff.getDate() - 7);
      } else if (timeframe === "30d") {
        cutoff.setDate(cutoff.getDate() - 30);
      }
      matchesTimeframe = logTime >= cutoff.getTime();
    }

    const matchesSearch =
      userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      details.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entity.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ip.includes(searchQuery);

    const actLower = action.toLowerCase();
    const matchesAction =
      actionFilter === "all"
        ? true
        : actionFilter === "sign-in"
        ? actLower.includes("sign") || actLower.includes("login") || actLower.includes("auth") || actLower.includes("session")
        : actLower.includes(actionFilter.toLowerCase());
    const matchesEntity = entityFilter === "all" || entity.toLowerCase().includes(entityFilter.toLowerCase());
    const matchesUser = userFilter === "all" || userName.toLowerCase().includes(userFilter.toLowerCase());

    return matchesTimeframe && matchesSearch && matchesAction && matchesEntity && matchesUser;
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, actionFilter, entityFilter, userFilter, timeframe]);

  const eventsThisWeek = filteredLogs.length;
  const updatesCount = filteredLogs.filter((l: any) => {
    const act = (l.action || "").toLowerCase();
    return act.includes("update") || act.includes("stage") || act.includes("edit") || act.includes("enabled") || act.includes("disabled");
  }).length;
  const deletionsCount = filteredLogs.filter((l: any) => {
    const act = (l.action || "").toLowerCase();
    return act.includes("delete") || act.includes("remove") || act.includes("reject");
  }).length;
  const signInsCount = filteredLogs.filter((l: any) => {
    const act = (l.action || "").toLowerCase();
    return act.includes("sign") || act.includes("login") || act.includes("auth") || act.includes("session");
  }).length;

  const paginatedLogs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredLogs.slice(start, start + pageSize);
  }, [filteredLogs, page, pageSize]);

  const getActionBadge = (action: string) => {
    const act = (action || "").toLowerCase();
    if (act.includes("create") || act.includes("add")) {
      return {
        label: "Create",
        pill: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-500/30",
        dot: "bg-emerald-400",
      };
    }
    if (act.includes("approve") || act.includes("verified")) {
      return {
        label: "Approve",
        pill: "bg-teal-500/15 text-teal-800 dark:text-teal-400 border-teal-500/30",
        dot: "bg-teal-400",
      };
    }
    if (act.includes("send") || act.includes("message")) {
      return {
        label: "Send",
        pill: "bg-sky-500/15 text-sky-800 dark:text-sky-400 border-sky-500/30",
        dot: "bg-sky-400",
      };
    }
    if (act.includes("delete") || act.includes("remove")) {
      return {
        label: "Delete",
        pill: "bg-rose-500/15 text-rose-800 dark:text-rose-400 border-rose-500/30",
        dot: "bg-rose-400",
      };
    }
    if (act.includes("sign") || act.includes("login")) {
      return {
        label: "Sign-in",
        pill: "bg-purple-500/15 text-purple-800 dark:text-purple-400 border-purple-500/30",
        dot: "bg-purple-400",
      };
    }
    return {
      label: "Update",
      pill: "bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30",
      dot: "bg-amber-400",
    };
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Header matching Screenshot 9 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-slate-800 text-white flex items-center justify-center shadow-sm shrink-0 border border-slate-700/60">
            <Shield className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Activity Log
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Record of sensitive actions in your firm
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Select value={timeframe} onValueChange={setTimeframe}>
            <SelectTrigger className="w-[130px] h-9 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="Last 7 days" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-3.5 flex items-center gap-1.5"
            onClick={() => {
              downloadCsv(
                `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
                ["Timestamp", "Actor", "Action", "Entity Type", "Entity ID", "IP Address", "Details"],
                filteredLogs.map((log: any) => [
                  log.created_at ? format(new Date(log.created_at), "yyyy-MM-dd HH:mm:ss") : "",
                  log.actor_name || log.metadata?.user_name || log.user_name || "Staff",
                  log.action || "",
                  log.entity_type || log.resource_type || "",
                  log.entity_id || "",
                  log.ip_address || log.metadata?.ip || "",
                  log.metadata?.details || log.metadata?.title || log.details || "",
                ])
              );
              toast({ title: "Audit Logs Exported", description: `Downloaded ${filteredLogs.length} audit event(s) to CSV.` });
            }}
          >
            <Download className="h-3.5 w-3.5 text-muted-foreground" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* 4 Dynamic KPI Cards (real DB counts, zero fallbacks) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#6366f1] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Clock className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{eventsThisWeek}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Events this week</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#f59e0b] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Edit3 className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{updatesCount}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Updates</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#f43f5e] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Trash2 className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{deletionsCount}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Deletions</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5 relative overflow-hidden shadow-xs hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#10b981] text-white flex items-center justify-center shrink-0 shadow-sm">
              <LogIn className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <p className="text-2xl font-black tracking-tight text-foreground">{signInsCount}</p>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">Sign-ins</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Search and Filters Row matching Screenshot 9 */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by user, entity or detail..."
            className="pl-10 h-10 rounded-xl bg-card border-border text-xs w-full shadow-xs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0 justify-end">
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-[125px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="All actions" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All actions</SelectItem>
              <SelectItem value="update">Update</SelectItem>
              <SelectItem value="create">Create</SelectItem>
              <SelectItem value="approve">Approve</SelectItem>
              <SelectItem value="send">Send</SelectItem>
              <SelectItem value="delete">Delete</SelectItem>
              <SelectItem value="sign-in">Sign-in</SelectItem>
            </SelectContent>
          </Select>

          <Select value={entityFilter} onValueChange={setEntityFilter}>
            <SelectTrigger className="w-[125px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="All entities" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All entities</SelectItem>
              <SelectItem value="matter">Matter</SelectItem>
              <SelectItem value="document">Document</SelectItem>
              <SelectItem value="message">Message</SelectItem>
              <SelectItem value="practice">Practice</SelectItem>
              <SelectItem value="lead">Lead</SelectItem>
              <SelectItem value="session">Session</SelectItem>
            </SelectContent>
          </Select>

          <Select value={userFilter} onValueChange={setUserFilter}>
            <SelectTrigger className="w-[140px] h-10 rounded-xl bg-card border-border text-xs shadow-xs">
              <SelectValue placeholder="All users" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All users</SelectItem>
              {uniqueActors.map((actor) => (
                <SelectItem key={actor} value={actor.toLowerCase()}>
                  {actor}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Audit Logs Table matching Screenshot 9 */}
      <Card className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-border/70 bg-raised/30 hover:bg-transparent">
                <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pl-6">TIME</TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">USER</TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">ACTION</TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">ENTITY</TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5">DETAILS</TableHead>
                <TableHead className="text-xs font-bold uppercase tracking-wider text-muted-foreground py-3.5 pr-6 text-right">IP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedLogs.length > 0 ? (
                paginatedLogs.map((log: any, idx: number) => {
                  const userName = log.actor_name || log.metadata?.user_name || log.user_name || log.metadata?.user_email || "System";
                  const initials = userName.split(" ").filter(Boolean).map((n: string) => n[0]).join("").slice(0, 2).toUpperCase() || "SY";
                  const actionInfo = getActionBadge(log.action || "Update");
                  const entity = log.entity_type || log.resource_type || "matter";
                  const details =
                    log.metadata?.details ||
                    (log.metadata?.practice_name && log.metadata?.after && typeof log.metadata.after.enabled === "boolean"
                      ? `${log.metadata.practice_name}: ${log.metadata.before?.enabled ? "on" : "off"} → ${log.metadata.after.enabled ? "on" : "off"}`
                      : null) ||
                    log.metadata?.title ||
                    log.details ||
                    log.action ||
                    "Updated record";
                  const ip = log.ip_address || log.metadata?.ip || "—";
                  const timeStr = log.created_at ? format(new Date(log.created_at), "MMM d, h:mm a") : "Nov 16, 11:48 PM";

                  const userColors = ["bg-[#f59e0b] text-slate-950", "bg-[#6366f1] text-white", "bg-[#10b981] text-white", "bg-[#f43f5e] text-white"];
                  const avatarColor = userColors[Math.abs(userName.charCodeAt(0)) % userColors.length];

                  return (
                    <TableRow key={log.id || idx} className="border-b border-border/50 hover:bg-raised/40 transition-colors">
                      <TableCell className="py-3.5 pl-6 text-xs text-muted-foreground font-mono">
                        {timeStr}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className={cn("size-6 rounded-full font-bold text-[10px] flex items-center justify-center shrink-0 shadow-xs", avatarColor)}>
                            {initials}
                          </div>
                          <span className="text-xs font-semibold text-foreground truncate max-w-[130px]">
                            {userName}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5">
                        <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs", actionInfo.pill)}>
                          <span className={cn("size-1.5 rounded-full shrink-0", actionInfo.dot)} />
                          <span>{actionInfo.label}</span>
                        </span>
                      </TableCell>
                      <TableCell className="py-3.5">
                        <span className="text-xs font-mono font-medium px-2 py-0.5 rounded bg-muted/60 text-muted-foreground">
                          {entity}
                        </span>
                      </TableCell>
                      <TableCell className="py-3.5 text-xs text-foreground font-medium">
                        {details}
                      </TableCell>
                      <TableCell className="py-3.5 pr-6 text-right font-mono text-xs text-muted-foreground">
                        {ip}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-xs">
                    No audit records found matching your filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <div className="p-4 border-t border-border/70">
          <DataTablePagination
            currentPage={page}
            totalItems={filteredLogs.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="audit logs"
          />
        </div>
      </Card>
    </motion.div>
  );
}
