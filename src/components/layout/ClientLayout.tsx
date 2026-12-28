import { useEffect, useMemo } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  ClipboardList,
  FileText,
  Calendar,
  CreditCard,
  MessageSquare,
  Activity,
  Bell,
  LogOut,
  Scale,
  ChevronsUpDown,
  ExternalLink,
  Moon,
  Sun,
  Settings,
} from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/useAuth";
import { resolveAvatarUrl } from "@/services/authService";
import { useTenant } from "@/contexts/TenantContext";
import { useClientProfile } from "@/hooks/useClientData";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { getEnabledPracticeAreas } from "./staff-nav-config";
import { useRealtimeNotifications } from "@/hooks/useRealtimeNotifications";
import { useUIStore } from "@/stores/useUIStore";
import { initials } from "@/components/shared/page";
import { cn } from "@/lib/utils";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/client" },
  { icon: ClipboardList, label: "Intake", path: "/client/intake" },
  { icon: FileText, label: "Documents", path: "/client/documents" },
  { icon: Calendar, label: "Appointments", path: "/client/appointments" },
  { icon: CreditCard, label: "Payments", path: "/client/payments" },
  { icon: MessageSquare, label: "Messages", path: "/client/messages" },
  { icon: Activity, label: "Case Status", path: "/client/status" },
  { icon: Settings, label: "Settings", path: "/client/settings" },
];

function ClientAppSidebar({ onSignOut }: { onSignOut: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { branding } = useTenant();
  const { data: profile } = useClientProfile();
  const { theme, toggleTheme } = useUIStore();
  const { isMobile } = useSidebar();

  const displayName = profile?.full_name || user?.email || "Client";
  const avatarInitials = initials(displayName);

  const isActive = (path: string) => {
    if (path === "/client") return pathname === "/client";
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="!h-auto px-2 py-2 hover:bg-transparent">
              <NavLink to="/client" className="flex items-center justify-start w-full">
                <img
                  src="/practice-portal-logo.png"
                  alt="Practice Portal"
                  className="h-11 w-auto max-w-full object-contain group-data-[collapsible=icon]:hidden dark:hidden"
                />
                <img
                  src="/practice-portal-logo-dark.png"
                  alt="Practice Portal"
                  className="hidden h-11 w-auto max-w-full object-contain group-data-[collapsible=icon]:hidden dark:block"
                />
                <img
                  src="/practice-portal-icon.png"
                  alt="Practice Portal"
                  className="hidden size-8 object-contain group-data-[collapsible=icon]:block dark:hidden"
                />
                <img
                  src="/practice-portal-icon-dark.png"
                  alt="Practice Portal"
                  className="hidden size-8 object-contain group-data-[collapsible=icon]:dark:block"
                />
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs font-semibold tracking-wider uppercase text-muted-foreground/70">
            Client Portal
          </SidebarGroupLabel>
          <SidebarMenu>
            {navItems.map((item) => {
              const active = isActive(item.path);
              return (
                <SidebarMenuItem key={item.path}>
                  <SidebarMenuButton
                    asChild
                    isActive={active}
                    tooltip={item.label}
                    className={cn(
                      "relative transition-all duration-200 group/nav rounded-xl",
                      active && "bg-sidebar-accent font-semibold text-amber-700 dark:text-amber-400 shadow-xs"
                    )}
                  >
                    <NavLink to={item.path} className="flex items-center gap-2.5 w-full">
                      {active && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]" />
                      )}
                      <item.icon
                        className={cn(
                          "size-4 shrink-0 transition-colors",
                          active ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground group-hover/nav:text-foreground"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground rounded-xl p-2 hover:bg-sidebar-accent transition-colors"
                >
                  <div className="size-8 rounded-full bg-gradient-to-br from-[#ea8a00] to-[#f59e0b] text-slate-950 font-extrabold text-xs flex items-center justify-center shrink-0 shadow-sm overflow-hidden">
                    {user?.avatar_url ? (
                      <img
                        src={resolveAvatarUrl(user.avatar_url) || user.avatar_url}
                        alt={avatarInitials}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          if (e.currentTarget.parentElement) {
                            e.currentTarget.parentElement.textContent = avatarInitials;
                          }
                        }}
                      />
                    ) : (
                      avatarInitials
                    )}
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight ml-2">
                    <span className="truncate font-bold text-foreground">{displayName}</span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      Client Account
                    </span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-56"
                side={isMobile ? "bottom" : "right"}
                align="end"
                sideOffset={4}
              >
                <DropdownMenuLabel className="font-normal">
                  <div className="grid text-sm leading-tight">
                    <span className="truncate font-medium">{displayName}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {profile?.email || user?.email}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={toggleTheme}>
                    {theme === "dark" ? <Sun /> : <Moon />}
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onSignOut}>
                  <LogOut />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

const ClientLayout = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, signOut, loading } = useAuth();
  const { branding } = useTenant();
  const { isLoading: profileLoading } = useClientProfile();
  const { theme, toggleTheme } = useUIStore();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useRealtimeNotifications(
    user?.id,
    "client"
  );

  const currentItem = navItems.find((item) =>
    item.path === "/client" ? pathname === "/client" : pathname.startsWith(item.path)
  );

  useEffect(() => {
    const firmName = branding.firm_name || "Practice Portal";
    document.title = `${currentItem?.label || "Dashboard"} · ${firmName}`;
  }, [currentItem?.label, branding.firm_name]);

  // Scope On-Time-Love tokens onto document.body while inside /client
  useEffect(() => {
    document.body.classList.add("otn-admin");
    if (theme === "dark") {
      document.body.classList.add("dark");
      document.documentElement.classList.add("dark");
    } else {
      document.body.classList.remove("dark");
      document.documentElement.classList.remove("dark");
    }
    return () => {
      document.body.classList.remove("otn-admin");
      document.body.classList.remove("dark");
      document.documentElement.classList.remove("dark");
    };
  }, [theme]);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/sign-in?tab=client");
    }
  }, [user, loading, navigate]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/sign-in?tab=client");
  };

  if (loading || profileLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
          className="flex h-10 w-10 items-center justify-center rounded-lg border bg-card"
        >
          <Scale className="h-5 w-5 text-foreground" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <SidebarProvider className="min-w-0 max-w-full overflow-x-hidden">
      <ClientAppSidebar onSignOut={handleSignOut} />
      <SidebarInset className="min-w-0 max-w-full overflow-x-hidden">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:rounded-t-xl">
          <div className="flex w-full items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden md:block text-muted-foreground">
                  Client Portal
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{currentItem?.label || "Dashboard"}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>

            <div className="ml-auto flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative h-9 w-9 rounded-xl" aria-label="Notifications">
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f43f5e] px-1 text-[10px] font-bold text-white shadow-xs">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                  <div className="flex items-center justify-between border-b px-3 py-2.5">
                    <span className="text-sm font-semibold">Notifications</span>
                    {unreadCount > 0 && (
                      <Button variant="ghost" size="sm" onClick={markAllAsRead} className="h-7 px-2 text-xs">
                        Mark all read
                      </Button>
                    )}
                  </div>
                  <ScrollArea className="h-72">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-sm text-muted-foreground">
                        No notifications yet
                      </div>
                    ) : (
                      notifications.slice(0, 10).map((notification) => (
                        <DropdownMenuItem
                          key={notification.id}
                          onClick={() => {
                            markAsRead(notification.id);
                            if (notification.link) navigate(notification.link);
                          }}
                          className="flex cursor-pointer flex-col items-start gap-0.5 px-3 py-2.5"
                        >
                          <div className="flex w-full items-center gap-2">
                            {!notification.read && (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#f43f5e]" />
                            )}
                            <span className="text-sm font-medium">{notification.title}</span>
                          </div>
                          <span className="text-xs text-muted-foreground">{notification.description}</span>
                          <span className="text-[11px] text-muted-foreground/70">
                            {format(notification.timestamp, "MMM d, h:mm a")}
                          </span>
                        </DropdownMenuItem>
                      ))
                    )}
                  </ScrollArea>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={toggleTheme}
                aria-label="Toggle theme"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </header>

        <main className="flex flex-1 flex-col min-w-0 w-full max-w-full p-4 md:p-6 lg:p-8 overflow-x-hidden">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
};

export default ClientLayout;
