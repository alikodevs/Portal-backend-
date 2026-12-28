import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";
import { Activity, CheckCircle2, Circle, Loader2, Dot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useClientMatters, useActiveClientMatter } from "@/hooks/useClientData";
import { ClientMatterSwitcher } from "@/components/client/ClientMatterSwitcher";
import { matterStageLabels, caseTypeLabels } from "@/lib/types";
import { getStagesForPractice } from "@/lib/workflowStages";
import { normalizePracticeKey } from "@/lib/practiceRegistry";
import { DISCLAIMERS } from "@/lib/constants";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";

const stageOrder = [
  "INTAKE",
  "CONSULT_DONE",
  "RETAINED",
  "DOCS_PENDING",
  "DOCS_COMPLETE",
  "PREP",
  "REVIEW",
  "FILED",
  "DECISION",
  "CLOSED",
];

const stageDescriptions: Record<string, string> = {
  INTAKE: "We're gathering your initial information",
  CONSULT_DONE: "Consultation completed, reviewing your case",
  RETAINED: "You've retained our services, case initiated",
  DOCS_PENDING: "Waiting for required documents",
  DOCS_COMPLETE: "All documents received and verified",
  PREP: "Preparing your application package",
  REVIEW: "Final review of your application",
  FILED: "Application submitted to USCIS",
  DECISION: "Waiting for USCIS decision",
  CLOSED: "Case closed",
};

const ClientStatusContent = () => {
  const { data: matters, isLoading } = useClientMatters();
  const { activeMatter: currentMatter, setActiveMatterId } = useActiveClientMatter(matters);
  const practiceKey = currentMatter
    ? normalizePracticeKey((currentMatter as any).practice_area || currentMatter.case_type)
    : "immigration";
  const practiceStages = getStagesForPractice(practiceKey);
  const dynamicStageKeys = practiceStages.length > 0 ? practiceStages.map((s) => s.key) : stageOrder;
  const activeStageKey = (currentMatter as any)?.current_stage_key || currentMatter?.stage || "";
  const norm = (v: string) => v.toLowerCase().replace(/[\s-_]+/g, "");
  const currentStageIndex = activeStageKey
    ? dynamicStageKeys.findIndex((k) => norm(k) === norm(activeStageKey))
    : -1;
  const progressPercent =
    currentStageIndex >= 0 ? ((currentStageIndex + 1) / dynamicStageKeys.length) * 100 : 0;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!currentMatter) {
    return (
      <Page className="max-w-lg">
        <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardContent className="p-8">
            <EmptyState
              icon={Activity}
              title="No Active Case"
              description="You don't have an active case yet. Schedule a consultation to get started."
              action={
                <Link to="/book">
                  <Button size="sm">Schedule Consultation</Button>
                </Link>
              }
            />
          </CardContent>
        </Card>
      </Page>
    );
  }

  return (
    <Page className="max-w-3xl">
      <PageHeader
        title="Case Status"
        description="Track the progress of your case"
        actions={
          <ClientMatterSwitcher
            matters={matters}
            activeMatterId={currentMatter?.id}
            onSelect={setActiveMatterId}
          />
        }
      />

      {/* Case Summary */}
      <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">{currentMatter.title}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {caseTypeLabels[currentMatter.case_type as keyof typeof caseTypeLabels]}
              </p>
            </div>
            <StatusBadge
              status={currentMatter.stage || "INTAKE"}
              label={matterStageLabels[currentMatter.stage as keyof typeof matterStageLabels]}
            />
          </div>

          <div>
            <div className="h-2.5 rounded-full bg-raised border border-border/50 overflow-hidden mb-2">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-500 rounded-full shadow-xs"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {Math.round(progressPercent)}% Complete
            </p>
          </div>

          {currentMatter.stage && stageDescriptions[currentMatter.stage] && (
            <p className="rounded-md border bg-muted/40 p-3 text-sm text-foreground">
              {stageDescriptions[currentMatter.stage]}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Progress Timeline */}
      <Card>
        <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
          <CardTitle className="text-base font-semibold">Case Progress</CardTitle>
          <CardDescription>Milestone timeline for your matter</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative">
            {(practiceStages.length > 0
              ? practiceStages.map((s) => ({ key: s.key, label: s.label }))
              : stageOrder.map((s) => ({
                  key: s,
                  label: matterStageLabels[s as keyof typeof matterStageLabels] || s,
                }))
            ).map((stageItem, index, arr) => {
              const stage = stageItem.key;
              const isCompleted = index < currentStageIndex;
              const isCurrent = index === currentStageIndex;
              const isPending = index > currentStageIndex;

              return (
                <div key={stageItem.key} className="flex gap-4 pb-6 last:pb-0">
                  <div className="flex flex-col items-center">
                    <div
                      className={cn(
                        "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all",
                        isCompleted
                          ? "bg-[#0284c7] text-white border border-[#0284c7] shadow-xs"
                          : isCurrent
                          ? "bg-[#f59e0b] text-slate-950 font-black border border-amber-500 shadow-md ring-2 ring-amber-400/30"
                          : "bg-slate-100 dark:bg-raised text-muted-foreground border border-border/80"
                      )}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : isCurrent ? (
                        <Dot className="h-6 w-6" />
                      ) : (
                        <Circle className="h-3.5 w-3.5" />
                      )}
                    </div>
                    {index < arr.length - 1 && (
                      <div
                        className={cn(
                          "w-0.5 flex-1 mt-1.5",
                          isCompleted ? "bg-[#0284c7]" : "bg-border/60"
                        )}
                      />
                    )}
                  </div>

                  <div className="flex-1 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-medium ${
                          isPending ? "text-muted-foreground" : "text-foreground"
                        }`}
                      >
                        {stageItem.label}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-full">
                          Current stage
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {practiceKey !== "immigration" && stage === "FILED"
                        ? "Filing or submission completed"
                        : practiceKey !== "immigration" && stage === "DECISION"
                        ? "Awaiting decision or resolution"
                        : stageDescriptions[stage]}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {practiceKey === "immigration" && (
        <p className="text-xs text-muted-foreground text-center">{DISCLAIMERS.caseStatus}</p>
      )}
    </Page>
  );
};

export default ClientStatusContent;
