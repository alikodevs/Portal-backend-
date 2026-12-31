import { cn } from "@/lib/utils";
import { ClientBalance } from "@/features/billing/ClientBalance";
import { Link } from "react-router-dom";
import {
  FileText,
  Calendar,
  MessageSquare,
  CreditCard,
  ArrowRight,
  Clock,
  Upload,
  Activity,
  Loader2,
  CheckSquare,
  Check,
} from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  useClientProfile,
  useClientDashboardStats,
  useClientInvoices,
  useClientMatters,
  useActiveClientMatter,
  useClientTasks,
  useToggleClientTask,
} from "@/hooks/useClientData";
import { ClientMatterSwitcher } from "@/components/client/ClientMatterSwitcher";
import { matterStageLabels, caseTypeLabels } from "@/lib/types";
import { DISCLAIMERS } from "@/lib/constants";
import { Page, PageHeader, EmptyState } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";

const ClientDashboardContent = () => {
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: stats, isLoading: statsLoading } = useClientDashboardStats();
  const invoices = useClientInvoices();
  const { data: matters } = useClientMatters();
  const { activeMatter: currentMatter, setActiveMatterId } = useActiveClientMatter(matters);
  const { data: clientTasks = [] } = useClientTasks();
  const toggleTask = useToggleClientTask();

  const isLoading = profileLoading || statsLoading;
  const nextAppointment = stats?.nextAppointment;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!profile) {
    return (
      <Page>
        <Card className="max-w-2xl mx-auto rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardContent className="p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center">
                <Activity className="h-6 w-6 text-muted-foreground" />
              </div>
              <h2 className="text-lg font-semibold text-foreground">Welcome to the Client Portal</h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Get started by completing your next steps below while our team sets up your file.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Link to="/client/intake" className="block">
                <div className="rounded-xl border p-4 hover:bg-raised/60 transition-colors h-full flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">Complete intake</span>
                    <StatusBadge status="PENDING" label="Pending" />
                  </div>
                  <p className="text-xs text-muted-foreground">Tell us about your legal matter.</p>
                </div>
              </Link>
              <Link to="/client/documents" className="block">
                <div className="rounded-xl border p-4 hover:bg-raised/60 transition-colors h-full flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">Upload documents</span>
                    <StatusBadge status="PENDING" label="Pending" />
                  </div>
                  <p className="text-xs text-muted-foreground">Share IDs or supporting records.</p>
                </div>
              </Link>
              <Link to="/book" className="block">
                <div className="rounded-xl border p-4 hover:bg-raised/60 transition-colors h-full flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">Book consultation</span>
                    <StatusBadge status={nextAppointment ? "DONE" : "PENDING"} label={nextAppointment ? "Done" : "Pending"} />
                  </div>
                  <p className="text-xs text-muted-foreground">Schedule a time with our team.</p>
                </div>
              </Link>
            </div>
          </CardContent>
        </Card>
      </Page>
    );
  }

  const statCards = [
    {
      label: "Case Status",
      icon: Activity,
      bg: "bg-gradient-to-br from-[#4f46e5] via-[#5c54f5] to-[#7064f7] shadow-lg shadow-indigo-500/20",
      content: currentMatter ? (
        <div className="mt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/20">
            {matterStageLabels[currentMatter.stage as keyof typeof matterStageLabels] || currentMatter.stage}
          </span>
        </div>
      ) : (
        <div className="mt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-white/20 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full border border-white/20">
            No active case
          </span>
        </div>
      ),
    },
    {
      label: "Documents Needed",
      icon: FileText,
      value: stats?.pendingDocuments || 0,
      bg: "bg-gradient-to-br from-[#f59e0b] via-[#ea580c] to-[#f97316] shadow-lg shadow-amber-500/20",
    },
    {
      label: "Unread Messages",
      icon: MessageSquare,
      value: stats?.unreadMessages || 0,
      bg: "bg-gradient-to-br from-[#8b5cf6] via-[#7c3aed] to-[#9333ea] shadow-lg shadow-purple-500/20",
    },
    {
      label: "Balance Due",
      icon: CreditCard,
      value: invoices.isLoading ? 'Loading…' : <ClientBalance invoices={invoices.data} />,
      bg: "bg-gradient-to-br from-[#10b981] via-[#059669] to-[#047857] shadow-lg shadow-emerald-500/20",
    },
  ];

  return (
    <Page>
      <PageHeader
        title={`Welcome back, ${profile.full_name.split(" ")[0]}`}
        description="Here's an overview of your active legal matters, documents, and upcoming appointments."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ClientMatterSwitcher
              matters={matters}
              activeMatterId={currentMatter?.id}
              onSelect={setActiveMatterId}
            />
            <Link to="/client/documents">
              <Button size="sm" className="btn-gold font-bold rounded-xl shadow-md">
                <Upload className="h-4 w-4 mr-1.5" />
                Upload Document
              </Button>
            </Link>
          </div>
        }
      />

      {/* KPI Strip matching firm dashboard */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <div
            key={stat.label}
            className={cn(
              "relative overflow-hidden rounded-2xl p-5 text-white transition-all duration-200 select-none",
              stat.bg
            )}
          >
            <div className="flex items-center justify-between">
              <div className="size-8 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-white shrink-0 border border-white/10 shadow-xs">
                <stat.icon className="size-4" />
              </div>
            </div>
            <div className="mt-3">
              {stat.content ? (
                <>
                  <p className="text-lg sm:text-xl font-black text-white truncate leading-tight">
                    {currentMatter?.title || "Active Matter"}
                  </p>
                  <p className="text-xs font-semibold text-white/90 mt-1">{stat.label}</p>
                  {stat.content}
                </>
              ) : (
                <>
                  <p className="text-3xl font-black text-white tabular-nums tracking-tight">{stat.value}</p>
                  <p className="text-xs font-semibold text-white/90 mt-0.5">{stat.label}</p>
                </>
              )}
            </div>
            <div className="absolute right-0 bottom-0 pointer-events-none opacity-25">
              <svg width="120" height="50" viewBox="0 0 120 50" fill="none">
                <path d="M0 40 Q 30 15 60 35 T 120 10" stroke="white" strokeWidth="2.5" fill="none" />
              </svg>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 rounded-2xl border border-border/80 bg-card shadow-sm">
          <CardHeader className="pb-4 border-b border-border/50 bg-raised/20">
            <CardTitle className="text-base font-semibold">Your Case</CardTitle>
            <CardDescription>Current matter summary and next milestone</CardDescription>
          </CardHeader>
          <CardContent>
            {currentMatter ? (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border/60 bg-raised/40 p-3.5 hover:bg-raised/70 transition-colors">
                    <div className="text-xs text-muted-foreground">Case Type</div>
                    <div className="text-sm font-medium mt-1">
                      {caseTypeLabels[currentMatter.case_type as keyof typeof caseTypeLabels] ||
                        currentMatter.case_type}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-raised/40 p-3.5 hover:bg-raised/70 transition-colors">
                    <div className="text-xs text-muted-foreground">Case Title</div>
                    <div className="text-sm font-medium mt-1">{currentMatter.title}</div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-raised/40 p-3.5 hover:bg-raised/70 transition-colors">
                    <div className="text-xs text-muted-foreground">Next Appointment</div>
                    <div className="text-sm font-medium mt-1 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                      {nextAppointment
                        ? format(new Date(nextAppointment.date_time), "MMM d, yyyy 'at' h:mm a")
                        : "None scheduled"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-raised/40 p-3.5 hover:bg-raised/70 transition-colors">
                    <div className="text-xs text-muted-foreground">Current Stage</div>
                    <div className="mt-1">
                      <StatusBadge
                        status={currentMatter.stage || "INTAKE"}
                        label={
                          matterStageLabels[currentMatter.stage as keyof typeof matterStageLabels] ||
                          "In Progress"
                        }
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to="/client/documents">
                    <Button size="sm" className="btn-gold font-bold rounded-xl shadow-xs">
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      Upload Documents
                    </Button>
                  </Link>
                  <Link to="/client/messages">
                    <Button variant="outline" size="sm" className="rounded-xl border-border/70 hover:bg-raised font-semibold text-xs">
                      <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
                      Send Message
                    </Button>
                  </Link>
                  <Link to="/client/status">
                    <Button variant="ghost" size="sm" className="rounded-xl hover:bg-raised font-semibold text-xs">
                      View Progress
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">
                  Get started by completing these next steps for your legal matter:
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Link to="/client/intake" className="block">
                    <div className="rounded-xl border p-4 hover:bg-raised/60 transition-colors h-full flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">Complete intake</span>
                        <StatusBadge status={clientTasks.some((t: any) => t.status === "DONE") ? "DONE" : "PENDING"} label="Pending" />
                      </div>
                      <p className="text-xs text-muted-foreground">Tell us about your legal matter.</p>
                    </div>
                  </Link>
                  <Link to="/client/documents" className="block">
                    <div className="rounded-xl border p-4 hover:bg-raised/60 transition-colors h-full flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">Upload documents</span>
                        <StatusBadge status={(stats?.pendingDocuments || 0) === 0 ? "PENDING" : "PENDING"} label="Pending" />
                      </div>
                      <p className="text-xs text-muted-foreground">Share IDs or supporting records.</p>
                    </div>
                  </Link>
                  <Link to="/book" className="block">
                    <div className="rounded-xl border p-4 hover:bg-raised/60 transition-colors h-full flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold">Book consultation</span>
                        <StatusBadge status={nextAppointment ? "DONE" : "PENDING"} label={nextAppointment ? "Done" : "Pending"} />
                      </div>
                      <p className="text-xs text-muted-foreground">Schedule a time with our team.</p>
                    </div>
                  </Link>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold">Quick Actions</CardTitle>
            <CardDescription>Common tasks in your portal</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              { to: "/client/documents", icon: FileText, label: "Upload Documents" },
              { to: "/client/appointments", icon: Calendar, label: "View Appointments" },
              { to: "/client/messages", icon: MessageSquare, label: "Contact Your Attorney" },
              { to: "/client/payments", icon: CreditCard, label: "View Invoices" },
            ].map((action) => (
              <Link key={action.to} to={action.to} className="block">
                <Button variant="outline" className="w-full justify-start font-normal">
                  <action.icon className="h-4 w-4 mr-2.5 text-muted-foreground" />
                  <span>{action.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 ml-auto text-muted-foreground" />
                </Button>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Action Checklist */}
      {clientTasks.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <CheckSquare className="h-4 w-4" />
              Action Checklist
            </CardTitle>
            <CardDescription>Items requested by your legal team</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {clientTasks.map((t: any) => {
              const isDone = t.status === "DONE";
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3"
                >
                  <div className="flex items-start gap-3">
                    <Button
                      type="button"
                      size="icon"
                      variant={isDone ? "default" : "outline"}
                      className="h-6 w-6 shrink-0 mt-0.5"
                      disabled={toggleTask.isPending}
                      onClick={() => toggleTask.mutate(t.id)}
                    >
                      {isDone && <Check className="h-3.5 w-3.5" />}
                    </Button>
                    <div>
                      <div className={`text-sm font-medium ${isDone ? "line-through text-muted-foreground" : ""}`}>
                        {t.title}
                      </div>
                      {t.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {t.due_date && <span>Due {format(new Date(t.due_date), "MMM d, yyyy")}</span>}
                    <StatusBadge status={t.status || "OPEN"} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* All Cases */}
      {matters && matters.length > 1 && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-semibold">All Your Cases</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {matters.map((matter) => (
              <div
                key={matter.id}
                className="flex items-center justify-between rounded-md border px-4 py-3"
              >
                <div>
                  <div className="text-sm font-medium">{matter.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {caseTypeLabels[matter.case_type as keyof typeof caseTypeLabels]}
                  </div>
                </div>
                <StatusBadge
                  status={matter.stage || "INTAKE"}
                  label={
                    matterStageLabels[matter.stage as keyof typeof matterStageLabels] ||
                    matter.stage
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground text-center">{DISCLAIMERS.caseStatus}</p>
    </Page>
  );
};

export default ClientDashboardContent;
