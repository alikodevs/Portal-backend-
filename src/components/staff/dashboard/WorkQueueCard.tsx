import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, FileText, Video } from "lucide-react";
import { appointmentService, documentService } from "@/services";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";

const SLA_TARGET = 80;

function QueueBars({
  requestedConsults,
  pendingDocs,
  openTasks,
  newLeads,
}: {
  requestedConsults: number;
  pendingDocs: number;
  openTasks: number;
  newLeads: number;
}) {
  const rows = [
    { label: "Consult requests", value: requestedConsults, href: "/app/appointments", color: "bg-[#f59e0b]" },
    { label: "Documents to review", value: pendingDocs, href: "/app/documents", color: "bg-[#38bdf8]" },
    { label: "Tasks due this week", value: openTasks, href: "/app/tasks", color: "bg-[#f43f5e]" },
    { label: "New leads to contact", value: newLeads, href: "/app/leads", color: "bg-[#a855f7]" },
  ];
  const max = Math.max(5, ...rows.map((r) => r.value));

  return (
    <div className="space-y-4">
      {rows.map((r) => (
        <Link key={r.label} to={r.href} className="group block space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground group-hover:text-foreground font-medium transition-colors">
              {r.label}
            </span>
            <span className="font-bold text-foreground tabular-nums text-xs">{r.value}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised border border-border/40">
            <div
              className={`h-full rounded-full transition-all duration-300 ${r.color}`}
              style={{ width: `${Math.min(100, (r.value / max) * 100)}%` }}
            />
          </div>
        </Link>
      ))}
    </div>
  );
}

export function WorkQueueCard({
  appointments = [],
  documents = [],
  tasks = [],
  leads = [],
  queue,
}: {
  appointments?: any[];
  documents?: any[];
  tasks?: any[];
  leads?: any[];
  queue?: {
    totalWaiting: number;
    consultRequests: number;
    documentsToReview: number;
    tasksDueThisWeek: number;
    newLeads: number;
    onTrackRate: number;
  };
}) {
  const requestedConsults = queue?.consultRequests ?? appointments.filter((a) => a.status === "REQUESTED").length;
  const pendingDocs = queue?.documentsToReview ?? documents.filter((d) => d.status === "PENDING").length;
  const openTasks = queue?.tasksDueThisWeek ?? tasks.filter((t) => t.status !== "DONE" && t.status !== "COMPLETED").length;
  const newLeads = queue?.newLeads ?? leads.filter((l) => l.status === "NEW").length;

  const totalPending = queue?.totalWaiting ?? (requestedConsults + pendingDocs + openTasks + newLeads);
  const totalCompleted = tasks.filter((t) => t.status === "DONE" || t.status === "COMPLETED").length;
  const onTrackRate = queue?.onTrackRate ?? (tasks.length > 0 ? Math.round((totalCompleted / tasks.length) * 100) : 100);

  return (
    <Card className="gap-5 rounded-2xl border border-border/80 bg-card shadow-sm flex flex-col justify-between">
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div>
          <CardTitle className="text-base font-bold text-foreground">Work queue</CardTitle>
          <CardDescription className="text-xs text-muted-foreground mt-0.5">
            Waiting for staff action
          </CardDescription>
        </div>
        <span className="text-2xl font-extrabold text-foreground tabular-nums">
          {totalPending}
        </span>
      </CardHeader>
      <CardContent className="space-y-6 pt-2">
        <QueueBars
          requestedConsults={requestedConsults}
          pendingDocs={pendingDocs}
          openTasks={openTasks}
          newLeads={newLeads}
        />

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="text-xs flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-emerald-700 dark:text-emerald-400">{onTrackRate}% on track</span>
            <span className="text-muted-foreground">Completion &amp; review rate this month</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

