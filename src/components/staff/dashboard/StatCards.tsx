import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DeltaBadge } from "@/components/shared/page";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { Briefcase, Clock, CheckSquare, DollarSign, type LucideIcon } from "lucide-react";

export type DashboardTimeframe = "today" | "7d" | "30d" | "ytd";

const PERIOD_LABEL: Record<DashboardTimeframe, string> = {
  today: "today",
  "7d": "in the last 7 days",
  "30d": "in the last 30 days",
  ytd: "this year",
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  delta?: string | number;
  footer: React.ReactNode;
  sub?: React.ReactNode;
  onClick?: () => void;
  emphasis?: boolean;
  icon: LucideIcon;
  variant: "indigo" | "amber" | "rose" | "emerald";
  sparklinePath?: string;
}

const VARIANT_CONFIGS = {
  indigo: {
    bg: "bg-gradient-to-br from-[#4f46e5] via-[#5c54f5] to-[#7064f7]",
    sparkline: "M0 26 C20 25, 40 18, 60 21 C80 23, 100 9, 120 4",
    shadow: "shadow-lg shadow-indigo-500/25",
  },
  amber: {
    bg: "bg-gradient-to-br from-[#f59e0b] via-[#ea580c] to-[#f97316]",
    sparkline: "M0 26 C25 24, 45 10, 70 18 C95 24, 105 12, 120 6",
    shadow: "shadow-lg shadow-amber-500/25",
  },
  rose: {
    bg: "bg-gradient-to-br from-[#f43f5e] via-[#e11d48] to-[#fb7185]",
    sparkline: "M0 12 C25 18, 45 28, 70 14 C95 24, 105 16, 120 22",
    shadow: "shadow-lg shadow-rose-500/25",
  },
  emerald: {
    bg: "bg-gradient-to-br from-[#10b981] via-[#059669] to-[#047857]",
    sparkline: "M0 26 C20 25, 45 18, 70 20 C95 22, 105 8, 120 4",
    shadow: "shadow-lg shadow-emerald-500/25",
  },
};

function StatCard({ label, value, unit, delta, footer, sub, onClick, icon: Icon, variant, sparklinePath }: StatCardProps) {
  const cfg = VARIANT_CONFIGS[variant];
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl p-5 text-white transition-all duration-200 cursor-pointer group hover:-translate-y-0.5 select-none",
        cfg.bg,
        cfg.shadow
      )}
      onClick={onClick}
    >
      {/* Top Row: Icon badge + Label on left, Delta pill on right */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm text-white shrink-0 shadow-sm border border-white/10">
            <Icon className="h-4 w-4" />
          </div>
          <span className="text-xs font-semibold text-white/95">{label}</span>
        </div>
        {delta !== undefined && (
          <span className="flex items-center gap-1 text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/10">
            {typeof delta === "number" ? `${delta >= 0 ? "↗ +" : "↘ "}${Math.abs(Math.round(delta))}%` : delta}
          </span>
        )}
      </div>

      {/* Middle Row: Giant Number + Sparkline */}
      <div className="mt-3.5 flex items-center justify-between">
        <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          {unit && <span className="text-2xl mr-0.5 font-bold text-white/90">{unit}</span>}
          {value}
        </div>
        <div className="w-24 h-10 shrink-0 opacity-85 group-hover:opacity-100 transition-opacity">
          <svg viewBox="0 0 120 32" className="w-full h-full overflow-visible">
            <path
              d={sparklinePath || cfg.sparkline}
              fill="none"
              stroke="white"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      {/* Bottom Row: Subtitle / Footer */}
      <div className="mt-3.5 text-xs text-white/85 truncate font-medium flex items-center justify-between">
        <span>{footer}</span>
      </div>
    </div>
  );
}

export function StatCards({
  matters,
  appointments,
  tasks,
  documents,
  invoices,
  leads,
  overview,
  isLoading,
  timeRange,
  canViewBilling = true,
  isScopedStaff = false,
}: {
  matters: any[];
  appointments: any[];
  tasks: any[];
  documents: any[];
  invoices: any[];
  leads: any[];
  overview?: any;
  isLoading?: boolean;
  timeRange: DashboardTimeframe;
  canViewBilling?: boolean;
  isScopedStaff?: boolean;
}) {
  const navigate = useNavigate();
  const [modal, setModal] = React.useState<{
    title: string;
    href: string;
    rows: [string, React.ReactNode][];
  } | null>(null);

  if (isLoading && !matters.length && !appointments.length && !overview) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[150px] rounded-xl" />
        ))}
      </div>
    );
  }

  const period = PERIOD_LABEL[timeRange];
  const cutoffDate = new Date();
  if (timeRange === "today") {
    cutoffDate.setHours(0, 0, 0, 0);
  } else if (timeRange === "7d") {
    cutoffDate.setDate(cutoffDate.getDate() - 7);
  } else if (timeRange === "ytd") {
    cutoffDate.setMonth(0, 1);
    cutoffDate.setHours(0, 0, 0, 0);
  } else {
    cutoffDate.setDate(cutoffDate.getDate() - 30);
  }
  const cutoff = cutoffDate.getTime();

  const isClosedMatter = (m: any) => m.stage === "CLOSED" || m.current_stage_key === "closed";
  const activeMatters = matters.filter((m) => !isClosedMatter(m));
  const newMatters = matters.filter((m) => m.created_at && new Date(m.created_at).getTime() >= cutoff);
  const pendingDocs = documents.filter((d) => d.status === "PENDING");
  const requestedAppts = appointments.filter((a) => a.status === "REQUESTED" || a.status === "ACCEPTED_PENDING_PAYMENT");
  const awaitingReview = pendingDocs.length + requestedAppts.length;
  const openTasks = tasks.filter((t) => t.status !== "DONE" && t.status !== "COMPLETED");
  const highTasks = openTasks.filter((t) => t.priority === "HIGH" || t.priority === "URGENT" || t.status === "OVERDUE");
  const overdueTasks = tasks.filter((t) => t.due_date && new Date(t.due_date).getTime() < Date.now() && t.status !== "COMPLETED");
  const newLeads = leads.filter((l) => l.status === "NEW");

  const unpaidInvoices = invoices.filter((i) => i.status === "DUE" || i.status === "OVERDUE" || i.status === "PENDING");
  const paidInvoices = invoices.filter((i) => i.status === "PAID");
  const paidTotal = paidInvoices.reduce((s, i) => s + Number(i.amount || 0), 0);
  const unpaidTotal = unpaidInvoices.reduce((s, i) => s + Number(i.amount || 0), 0);

  const kpis = overview?.kpis;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          variant="indigo"
          icon={Briefcase}
          label={isScopedStaff ? "My Active matters" : "Active matters"}
          value={kpis?.activeMatters?.value !== undefined ? Number(kpis.activeMatters.value).toLocaleString() : activeMatters.length.toLocaleString()}
          delta={kpis?.activeMatters?.delta ?? (newMatters.length > 0 ? `+${newMatters.length}` : "0")}
          footer={kpis?.activeMatters?.footer ?? `${newMatters.length} opened ${period}`}
          sparklinePath={kpis?.activeMatters?.sparkline}
          sub={isScopedStaff ? `${matters.length} assigned cases on file` : `${matters.length} total cases on file`}
          onClick={() =>
            setModal({
              title: isScopedStaff ? "My Assigned Matters" : "Matters Overview",
              href: "/app/matters",
              rows: [
                [isScopedStaff ? "My active matters" : "Active matters", activeMatters.length],
                ["Opened " + period, newMatters.length],
                ["In intake", matters.filter((m) => m.stage === "INTAKE" || m.current_stage_key === "intake_eligibility" || m.current_stage_key === "intake").length],
                ["Docs pending / Evidence", matters.filter((m) => m.stage === "DOCS_PENDING" || m.current_stage_key === "evidence_collection").length],
                ["Filed / Under review", matters.filter((m) => m.stage === "FILED" || m.stage === "REVIEW" || m.current_stage_key === "filed_receipt").length],
                ["Closed matters", matters.filter(isClosedMatter).length],
              ],
            })
          }
        />

        <StatCard
          variant="amber"
          icon={Clock}
          label="Awaiting review"
          value={kpis?.awaitingReview?.value ?? awaitingReview.toLocaleString()}
          emphasis={Boolean((kpis?.awaitingReview?.value ?? awaitingReview) > 0)}
          delta={kpis?.awaitingReview?.delta ?? "0"}
          footer={kpis?.awaitingReview?.footer ?? `${pendingDocs.length} documents · ${requestedAppts.length} consult requests`}
          sparklinePath={kpis?.awaitingReview?.sparkline}
          sub="Documents & consult requests"
          onClick={() =>
            setModal({
              title: "Review Queue",
              href: pendingDocs.length >= requestedAppts.length ? "/app/documents" : "/app/appointments",
              rows: [
                ["Pending client documents", pendingDocs.length],
                ["Consultations requested", appointments.filter((a) => a.status === "REQUESTED").length],
                ["Awaiting consult payment", appointments.filter((a) => a.status === "ACCEPTED_PENDING_PAYMENT").length],
                ["Approved documents", documents.filter((d) => d.status === "APPROVED").length],
              ],
            })
          }
        />

        <StatCard
          variant="rose"
          icon={CheckSquare}
          label="Tasks due & overdue"
          value={kpis?.tasksDue?.value ?? openTasks.length.toLocaleString()}
          delta={kpis?.tasksDue?.delta ?? "0"}
          footer={kpis?.tasksDue?.footer ?? `${highTasks.length} high priority · ${overdueTasks.length} overdue`}
          sparklinePath={kpis?.tasksDue?.sparkline}
          sub="High priority & overdue tasks"
          onClick={() =>
            setModal({
              title: "Tasks & Leads",
              href: "/app/tasks",
              rows: [
                ["Open tasks", openTasks.length],
                ["High priority / overdue", highTasks.length],
                ["Completed tasks", tasks.filter((t) => t.status === "DONE" || t.status === "COMPLETED").length],
                ["New leads", newLeads.length],
                ["Total leads", leads.length],
              ],
            })
          }
        />

        {canViewBilling ? (
          <StatCard
            variant="emerald"
            icon={DollarSign}
            label="Collected revenue"
            unit="$"
            value={
              kpis?.collectedRevenue?.value !== undefined
                ? Number(kpis.collectedRevenue.value).toLocaleString()
                : Math.round(paidTotal).toLocaleString()
            }
            delta={`${kpis?.collectedRevenue?.delta ?? "+0%"} ${period}`}
            footer={
              kpis?.collectedRevenue?.footer ??
              `$${Math.round(unpaidTotal).toLocaleString()} unpaid · ${unpaidInvoices.length} open invoices`
            }
            sparklinePath={kpis?.collectedRevenue?.sparkline}
            sub="Revenue and receivables"
            onClick={() =>
              setModal({
                title: "Billing Summary",
                href: "/app/billing",
                rows: [
                  ["Collected revenue", `$${kpis?.collectedRevenue?.value !== undefined ? Number(kpis.collectedRevenue.value).toLocaleString() : Math.round(paidTotal).toLocaleString()}`],
                  ["Paid invoices", paidInvoices.length],
                  ["Outstanding balance", `$${Math.round(unpaidTotal).toLocaleString()}`],
                  ["Due / Overdue invoices", unpaidInvoices.length],
                ],
              })
            }
          />
        ) : (
          <StatCard
            variant="emerald"
            icon={CheckSquare}
            label={isScopedStaff ? "Completed Milestones" : "Completed Tasks"}
            value={tasks.filter((t) => t.status === "DONE" || t.status === "COMPLETED").length.toLocaleString()}
            delta={`${openTasks.length} pending`}
            footer={`${openTasks.length} active tasks remaining`}
            sparklinePath={kpis?.tasksDue?.sparkline}
            sub="Assigned task resolutions"
            onClick={() =>
              setModal({
                title: "Task Performance",
                href: "/app/tasks",
                rows: [
                  ["Completed tasks", tasks.filter((t) => t.status === "DONE" || t.status === "COMPLETED").length],
                  ["Active tasks", openTasks.length],
                  ["High priority", highTasks.length],
                  ["Overdue", overdueTasks.length],
                ],
              })
            }
          />
        )}
      </div>

      <Dialog open={!!modal} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{modal?.title}</DialogTitle>
          </DialogHeader>
          <div className="divide-y text-sm">
            {modal?.rows.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between py-2.5">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-medium tabular-nums">{v}</span>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModal(null)}>
              Close
            </Button>
            {modal?.href && (
              <Button
                onClick={() => {
                  const target = modal.href;
                  setModal(null);
                  navigate(target);
                }}
              >
                Open section
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

