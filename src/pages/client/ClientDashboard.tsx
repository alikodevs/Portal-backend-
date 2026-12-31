import { Link, useNavigate, useLocation } from "react-router-dom";
import { LayoutDashboard, FileText, Calendar, CreditCard, MessageSquare, Activity, ClipboardList, LogOut, Scale, Bell, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DISCLAIMERS } from "@/lib/constants";
import { useAuth } from "@/hooks/useAuth";
import { useClientProfile, useClientDashboardStats, useClientInvoices, useClientMatters } from "@/hooks/useClientData";
import { ClientBalance } from "@/features/billing/ClientBalance";
import { useRealtimeNotifications } from "@/hooks/useRealtimeNotifications";
import { format } from "date-fns";
import { matterStageLabels, caseTypeLabels } from "@/lib/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/client" },
  { icon: ClipboardList, label: "Intake", path: "/client/intake" },
  { icon: FileText, label: "Documents", path: "/client/documents" },
  { icon: Calendar, label: "Appointments", path: "/client/appointments" },
  { icon: CreditCard, label: "Payments", path: "/client/payments" },
  { icon: MessageSquare, label: "Messages", path: "/client/messages" },
  { icon: Activity, label: "Case Status", path: "/client/status" },
];

const stageBadgeVariants: Record<string, "default" | "pending" | "success" | "info" | "secondary"> = {
  INTAKE: "info",
  CONSULT_DONE: "info",
  RETAINED: "default",
  DOCS_PENDING: "pending",
  DOCS_COMPLETE: "success",
  PREP: "default",
  REVIEW: "pending",
  FILED: "success",
  DECISION: "info",
  CLOSED: "secondary",
};

const ClientDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut, loading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useClientProfile();
  const { data: stats, isLoading: statsLoading } = useClientDashboardStats();
  const invoices = useClientInvoices();
  const { data: matters, isLoading: mattersLoading } = useClientMatters();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useRealtimeNotifications(user?.id, "client");

  const handleLogout = async () => {
    await signOut();
    navigate("/client-login");
  };

  // Check active nav item
  const getNavItemActive = (path: string) => location.pathname === path;

  const isLoading = authLoading || profileLoading || statsLoading;

  // Show loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="mt-2 text-muted-foreground">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  // If no profile, show welcome message for new clients
  if (!profile) {
    return (
      <div className="min-h-screen bg-background">
        <header className="sticky top-0 z-50 border-b bg-card">
          <div className="container flex h-16 items-center justify-between">
            <Link to="/" className="flex items-center gap-2">
              <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
                <Scale className="h-4 w-4 text-accent" />
              </div>
              <span className="font-display font-bold">Client Portal</span>
            </Link>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />Logout
            </Button>
          </div>
        </header>
        <div className="container py-16 text-center max-w-lg">
          <h1 className="font-display text-2xl font-bold mb-4">Welcome!</h1>
          <p className="text-muted-foreground mb-6">
            Your account has been created. Our team will set up your case file shortly. 
            You'll receive an email notification once your portal is ready.
          </p>
          <Link to="/booking">
            <Button variant="hero">Schedule a Consultation</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Get current matter info
  const currentMatter = matters?.[0];
  const nextAppointment = stats?.nextAppointment;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary flex items-center justify-center">
              <Scale className="h-4 w-4 text-accent" />
            </div>
            <span className="font-display font-bold">Client Portal</span>
          </Link>
          <div className="flex items-center gap-4">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 h-2 w-2 bg-accent rounded-full" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <div className="flex items-center justify-between px-3 py-2 border-b">
                  <span className="font-semibold text-sm">Notifications</span>
                  {unreadCount > 0 && (
                    <Button variant="ghost" size="sm" onClick={markAllAsRead} className="text-xs h-6">
                      Mark all read
                    </Button>
                  )}
                </div>
                <ScrollArea className="h-64">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-center text-muted-foreground text-sm">
                      No notifications yet
                    </div>
                  ) : (
                    notifications.slice(0, 10).map((notification) => (
                      <DropdownMenuItem
                        key={notification.id}
                        onClick={() => {
                          markAsRead(notification.id);
                          if (notification.link) {
                            navigate(notification.link);
                          }
                        }}
                        className={`flex flex-col items-start p-3 cursor-pointer ${
                          !notification.read ? 'bg-accent/5' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 w-full">
                          {!notification.read && (
                            <div className="h-2 w-2 rounded-full bg-accent shrink-0" />
                          )}
                          <span className="font-medium text-sm">{notification.title}</span>
                        </div>
                        <span className="text-xs text-muted-foreground mt-1">
                          {notification.description}
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                          {format(notification.timestamp, 'MMM d, h:mm a')}
                        </span>
                      </DropdownMenuItem>
                    ))
                  )}
                </ScrollArea>
              </DropdownMenuContent>
            </DropdownMenu>
            <span className="text-sm text-muted-foreground hidden sm:inline">
              {profile.full_name}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-2" />Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container py-8">
        <div className="grid gap-6 lg:grid-cols-4">
          {/* Sidebar Nav */}
          <aside className="lg:col-span-1">
            <nav className="space-y-1">
              {navItems.map((item) => {
                const isActive = getNavItemActive(item.path);
                return (
                  <Link 
                    key={item.path} 
                    to={item.path} 
                    className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                      isActive ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
                    }`}
                  >
                    <item.icon className="h-5 w-5" />
                    <span className="font-medium">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>

          {/* Main Content */}
          <main className="lg:col-span-3 space-y-6">
            <div>
              <h1 className="font-display text-2xl font-bold">
                Welcome Back, {profile.full_name.split(' ')[0]}!
              </h1>
              <p className="text-muted-foreground">Here's an overview of your case.</p>
            </div>

            {/* Stats Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-muted-foreground">Case Status</div>
                  {currentMatter ? (
                    <Badge 
                      variant={stageBadgeVariants[currentMatter.stage || "INTAKE"] || "default"} 
                      className="mt-1"
                    >
                      {matterStageLabels[currentMatter.stage as keyof typeof matterStageLabels] || currentMatter.stage}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="mt-1">No Active Case</Badge>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-muted-foreground">Documents Needed</div>
                  <div className="text-2xl font-bold text-foreground">
                    {stats?.pendingDocuments || 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-muted-foreground">Messages</div>
                  <div className="text-2xl font-bold text-foreground">
                    {stats?.unreadMessages || 0} new
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-muted-foreground">Balance Due</div>
                  <div className="text-2xl font-bold text-accent">
                    {invoices.isLoading ? 'Loading…' : <ClientBalance invoices={invoices.data} />}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Case Overview */}
            <Card>
              <CardHeader>
                <CardTitle>Your Case</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {currentMatter ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <div className="text-sm text-muted-foreground">Case Type</div>
                        <div className="font-medium">
                          {caseTypeLabels[currentMatter.case_type as keyof typeof caseTypeLabels] || currentMatter.case_type}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground">Case Title</div>
                        <div className="font-medium">{currentMatter.title}</div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground">Next Appointment</div>
                        <div className="font-medium">
                          {nextAppointment 
                            ? format(new Date(nextAppointment.date_time), "MMM d, yyyy 'at' h:mm a")
                            : "No upcoming appointments"
                          }
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-muted-foreground">Current Stage</div>
                        <div className="font-medium text-accent">
                          {matterStageLabels[currentMatter.stage as keyof typeof matterStageLabels] || "In Progress"}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-3 pt-4">
                      <Link to="/client/documents">
                        <Button variant="hero">Upload Documents</Button>
                      </Link>
                      <Link to="/client/messages">
                        <Button variant="outline">Send Message</Button>
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-muted-foreground mb-4">
                      No active case found. Schedule a consultation to get started.
                    </p>
                    <Link to="/booking">
                      <Button variant="hero">Book Consultation</Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Active Matters List (if multiple) */}
            {matters && matters.length > 1 && (
              <Card>
                <CardHeader>
                  <CardTitle>All Your Cases</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {matters.map((matter) => (
                      <div 
                        key={matter.id} 
                        className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                      >
                        <div>
                          <div className="font-medium">{matter.title}</div>
                          <div className="text-sm text-muted-foreground">
                            {caseTypeLabels[matter.case_type as keyof typeof caseTypeLabels]}
                          </div>
                        </div>
                        <Badge variant={stageBadgeVariants[matter.stage || "INTAKE"] || "default"}>
                          {matterStageLabels[matter.stage as keyof typeof matterStageLabels] || matter.stage}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            <p className="text-xs text-muted-foreground">{DISCLAIMERS.caseStatus}</p>
          </main>
        </div>
      </div>
    </div>
  );
};

export default ClientDashboard;
