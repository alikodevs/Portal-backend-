import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Plus, ShieldCheck, Briefcase } from "lucide-react";
import {
  useAppointments,
  useDocuments,
  useInvoices,
  useLeads,
  useMatters,
  useTasks,
  useDashboardOverview,
} from "@/hooks/useStaffData";
import { useAllAssignments } from "@/hooks/useEmployees";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { useAuth } from "@/hooks/useAuth";
import { useQueryClient } from "@tanstack/react-query";
import { isSuperAdmin, hasPermission, formatRoleName } from "@/lib/permissions";
import { Page, ErrorState } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StatCards, type DashboardTimeframe } from "@/components/staff/dashboard/StatCards";
import { ActivityTrendChartCard } from "@/components/staff/dashboard/ActivityTrendChartCard";
import { WorkQueueCard } from "@/components/staff/dashboard/WorkQueueCard";
import { RecentConsultationsCard } from "@/components/staff/dashboard/RecentConsultationsCard";
import { PracticeMixCard } from "@/components/staff/dashboard/PracticeMixCard";
import { UpcomingDeadlinesCard } from "@/components/staff/dashboard/UpcomingDeadlinesCard";
import { cn } from "@/lib/utils";

const RANGES: { id: DashboardTimeframe; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "ytd", label: "Year" },
];

const DashboardHome = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [timeRange, setTimeRange] = useState<DashboardTimeframe>("30d");
  const queryClient = useQueryClient();

  const overviewQ = useDashboardOverview(timeRange);
  const mattersQ = useMatters();
  const apptsQ = useAppointments();
  const tasksQ = useTasks();
  const docsQ = useDocuments();
  const invoicesQ = useInvoices();
  const leadsQ = useLeads();
  const suiteQ = useSuiteConfiguration();
  const assignmentsQ = useAllAssignments();

  // Role & Permissions check
  const isSuper = isSuperAdmin(user);
  const canViewAllMatters = isSuper || hasPermission(user, "view_all_matters");
  const canViewBilling = isSuper || hasPermission(user, "manage_billing");
  const myEmployeeId = user?.employee_id || user?.id;

  // Scope matters strictly to assigned caseload when not SuperAdmin
  const scopedMatters = useMemo(() => {
    const rawMatters = mattersQ.data ?? [];
    if (canViewAllMatters) return rawMatters;
    if (!myEmployeeId) return [];

    const assignedMatterIds = new Set<string>();
    (assignmentsQ.data ?? []).forEach((a) => {
      if (a.employee_id === myEmployeeId) {
        assignedMatterIds.add(a.matter_id);
      }
    });

    return rawMatters.filter((m: any) => {
      const staffList = Array.isArray(m.assigned_staff_ids) ? m.assigned_staff_ids : [];
      return (
        staffList.includes(myEmployeeId) ||
        assignedMatterIds.has(m.id)
      );
    });
  }, [mattersQ.data, canViewAllMatters, myEmployeeId, assignmentsQ.data]);

  // Scope tasks strictly to assigned tasks
  const scopedTasks = useMemo(() => {
    const rawTasks = tasksQ.data ?? [];
    if (canViewAllMatters) return rawTasks;
    if (!myEmployeeId) return rawTasks;

    return rawTasks.filter((t: any) => t.assigned_to === myEmployeeId || t.assigned_to === (user as any)?.id);
  }, [tasksQ.data, canViewAllMatters, myEmployeeId, user?.id]);

  // Scope appointments
  const scopedAppts = useMemo(() => {
    const rawAppts = apptsQ.data ?? [];
    if (canViewAllMatters) return rawAppts;
    if (!myEmployeeId) return rawAppts;

    return rawAppts.filter(
      (a: any) =>
        a.attorney_id === myEmployeeId ||
        a.assigned_to === myEmployeeId ||
        (a.assigned_staff && a.assigned_staff.id === myEmployeeId)
    );
  }, [apptsQ.data, canViewAllMatters, myEmployeeId]);


  const isLoading =
    overviewQ.isLoading ||
    mattersQ.isLoading ||
    apptsQ.isLoading ||
    tasksQ.isLoading ||
    docsQ.isLoading;
  const isFetching =
    overviewQ.isFetching ||
    mattersQ.isFetching ||
    apptsQ.isFetching ||
    tasksQ.isFetching ||
    docsQ.isFetching ||
    invoicesQ.isFetching ||
    leadsQ.isFetching;
  const isError = overviewQ.isError && mattersQ.isError && apptsQ.isError;

  const handleRefresh = () => {
    void overviewQ.refetch();
    void mattersQ.refetch();
    void apptsQ.refetch();
    void tasksQ.refetch();
    void docsQ.refetch();
    void invoicesQ.refetch();
    void leadsQ.refetch();
    void suiteQ.refetch();
    void assignmentsQ.refetch();
    void queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
  };

  const hour = new Date().getHours();
  const rawFullName =
    (user as any)?.full_name ||
    (user as any)?.user_metadata?.first_name ||
    (user as any)?.user_metadata?.full_name ||
    "";
  const userName =
    rawFullName.trim().split(/\s+/)[0] ||
    (user as any)?.email?.split("@")[0] ||
    "Staff";
  const greeting =
    hour < 12
      ? `Good morning, ${userName}`
      : hour < 18
      ? `Good afternoon, ${userName}`
      : `Good evening, ${userName}`;

  return (
    <Page className="space-y-6">
      {/* Top Welcome Header matching PDF proposal */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {greeting}
            </h1>
            {isSuper ? (
              <Badge className="bg-amber-500/15 text-amber-500 border-amber-500/30 text-xs px-2.5 py-0.5 font-bold flex items-center gap-1">
                <ShieldCheck className="size-3.5" />
                SuperAdmin Oversight
              </Badge>
            ) : (
              <Badge className="bg-sky-500/15 text-sky-400 border-sky-500/30 text-xs px-2.5 py-0.5 font-bold flex items-center gap-1">
                <Briefcase className="size-3.5" />
                {formatRoleName((user as any)?.role || "STAFF")} · Scoped View
              </Badge>
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {canViewAllMatters
              ? "Firm Executive Overview · Firm-wide caseload, financials, and practice operations"
              : "Personal Caseload Dashboard · Scoped strictly to your assigned matters, deadlines, and tasks"}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Timeframe selector */}
          <div className="flex items-center p-1 rounded-xl bg-raised/80 border border-border/70 shadow-sm">
            {RANGES.map((r) => {
              const active = timeRange === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => setTimeRange(r.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs transition-all",
                    active
                      ? "bg-[#f59e0b] text-slate-950 font-bold shadow-sm"
                      : "text-muted-foreground hover:text-foreground font-medium"
                  )}
                >
                  {r.label}
                </button>
              );
            })}
          </div>

          {/* Refresh button */}
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-xl border-border/70 bg-raised/80"
            onClick={handleRefresh}
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
          </Button>

          {/* Gold New Matter CTA */}
          <Button
            className="btn-gold font-bold h-9 px-4 rounded-xl shadow-md flex items-center gap-1.5"
            onClick={() => navigate("/app/matters?new=1")}
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            New Matter
          </Button>
        </div>
      </div>

      {isError ? (
        <ErrorState message="Could not load dashboard metrics." onRetry={handleRefresh} />
      ) : (
        <>
          {/* Row 1: 4 Main Hero KPI Cards */}
          <StatCards
            matters={scopedMatters}
            appointments={scopedAppts}
            tasks={scopedTasks}
            documents={docsQ.data ?? []}
            invoices={invoicesQ.data ?? []}
            leads={leadsQ.data ?? []}
            overview={canViewAllMatters ? overviewQ.data : undefined}
            isLoading={isLoading}
            timeRange={timeRange}
            canViewBilling={canViewBilling}
            isScopedStaff={!canViewAllMatters}
          />

          {/* Row 2: Matters over time + Work queue */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 [&>*]:h-full">
              <ActivityTrendChartCard
                matters={scopedMatters}
                appointments={scopedAppts}
                invoices={canViewBilling ? (invoicesQ.data ?? []) : []}
                trend={canViewAllMatters ? overviewQ.data?.trend : undefined}
                isLoading={isLoading}
              />
            </div>
            <div className="lg:col-span-1 [&>*]:h-full">
              <WorkQueueCard
                appointments={scopedAppts}
                documents={docsQ.data ?? []}
                tasks={scopedTasks}
                leads={canViewAllMatters ? (leadsQ.data ?? []) : []}
                queue={canViewAllMatters ? overviewQ.data?.queue : undefined}
              />
            </div>
          </div>

          {/* Row 3: Upcoming consultations + Caseload by practice + Deadlines */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <RecentConsultationsCard
              appointments={scopedAppts}
              consultations={canViewAllMatters ? overviewQ.data?.upcomingConsultations : undefined}
              isLoading={apptsQ.isLoading || overviewQ.isLoading}
            />
            <PracticeMixCard
              matters={scopedMatters}
              areas={suiteQ.data?.areas ?? []}
              types={suiteQ.data?.types ?? []}
              caseload={canViewAllMatters ? overviewQ.data?.caseload : undefined}
            />
            <UpcomingDeadlinesCard
              tasks={scopedTasks}
              deadlines={canViewAllMatters ? overviewQ.data?.upcomingDeadlines : undefined}
            />
          </div>
        </>
      )}
    </Page>
  );
};

export default DashboardHome;
