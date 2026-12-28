import { useEffect, useState, useMemo } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, ChevronsUpDown, ExternalLink, LogOut, Moon, Scale, Settings, Sun } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { resolveAvatarUrl } from "@/services/authService";
import { useTenant } from "@/contexts/TenantContext";
import { useSuiteConfiguration } from "@/hooks/useSuiteData";
import { useDashboardStats } from "@/features/dashboard/useDashboard";
import { useUIStore } from "@/stores/useUIStore";
import { useLeads, useMatters, useDocuments, useTasks, useMessageThreads } from "@/hooks/useStaffData";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { buildStaffNavGroups, type StaffNavGroup } from "./staff-nav-config";
import { SiteHeader } from "./SiteHeader";
import { CommandMenu } from "./CommandMenu";
import { initials } from "@/components/shared/page";
import { cn } from "@/lib/utils";
import { isSuperAdmin, formatRoleName } from "@/lib/permissions";
import { isPersonalInjuryMatter } from "@/lib/practiceManagement";


function StaffAppSidebar({
  navGroups,
  effectiveUser,
  onSignOut,
}: {
  navGroups: StaffNavGroup[];
  effectiveUser: any;
  onSignOut: () => void;
}) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { branding, tenant } = useTenant();
  const { data: stats } = useDashboardStats();
  const { theme, toggleTheme } = useUIStore();
  const { isMobile } = useSidebar();

  const currentUser = effectiveUser;
  const displayName = effectiveUser?.full_name || effectiveUser?.email || "Staff Member";
  const avatarInitials = initials(displayName);
  const fullPath = `${pathname}${search}`;

  const rawRole = (effectiveUser?.role || "STAFF").toUpperCase();
  const isSuper = isSuperAdmin(currentUser);
  const roleLabel = formatRoleName(rawRole);

  const departmentName = effectiveUser?.department;
  const departmentDisplay = departmentName ? departmentName.charAt(0).toUpperCase() + departmentName.slice(1) : "";
  const headerSubtitle = isSuper
    ? "Practice Admin · Seattle, WA"
    : departmentDisplay
    ? `${roleLabel} · ${departmentDisplay}`
    : `${roleLabel} · Seattle, WA`;

  const footerSubtitle = isSuper ? "Super Admin" : departmentDisplay ? `${roleLabel} · ${departmentDisplay}` : roleLabel;

  const { data: leads } = useLeads();
  const { data: matters } = useMatters();
  const { data: documents } = useDocuments();
  const { data: tasks } = useTasks();
  const { data: threads } = useMessageThreads();

  const [navLastSeen, setNavLastSeen] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const parsed = JSON.parse(localStorage.getItem("serawit_nav_last_seen") || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  const [openPracticeGroups, setOpenPracticeGroups] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const parsed = JSON.parse(localStorage.getItem("pp_open_practice_groups") || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  const togglePracticeGroup = (title: string) => {
    setOpenPracticeGroups((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem("pp_open_practice_groups", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const activeSeenSection = pathname.startsWith("/app/messages")
    ? "/app/messages"
    : pathname.startsWith("/app/leads")
    ? "/app/leads"
    : pathname.startsWith("/app/documents")
    ? "/app/documents"
    : pathname.startsWith("/app/tasks")
    ? "/app/tasks"
    : pathname.startsWith("/app/appointments") || pathname.startsWith("/app/calendar")
    ? "/app/appointments"
    : null;

  useEffect(() => {
    if (!activeSeenSection) return;
    const now = Date.now();
    setNavLastSeen((prev) => {
      const next = { ...prev, [activeSeenSection]: now };
      if (activeSeenSection === "/app/appointments" && stats?.todayAppointments !== undefined) {
        next["/app/appointments_count"] = stats.todayAppointments;
      }
      try {
        localStorage.setItem("serawit_nav_last_seen", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [activeSeenSection, threads, leads, documents, tasks, stats?.todayAppointments]);

  const isArrivedAfter = (dateVal: any, seenAt?: number) => {
    if (!seenAt) return true;
    const ms = dateVal ? new Date(dateVal).getTime() : 0;
    return ms > seenAt;
  };

  const newLeadsCount =
    activeSeenSection === "/app/leads"
      ? 0
      : (leads ?? []).filter(
          (l: any) =>
            (l.status === "NEW" || !l.status) &&
            isArrivedAfter(l.created_at || l.updated_at, navLastSeen["/app/leads"])
        ).length;

  const isMatterOpen = (m: any) => m.stage !== "CLOSED" && m.current_stage_key !== "closed";
  const isInjuryMatter = (m: any) => isPersonalInjuryMatter(m);
  const isImmiMatter = (m: any) => {
    const pk = String(m.practice_key || m.practice_area?.key || m.practice_area || m.area || "").toUpperCase();
    const ct = String(m.case_type || "").toUpperCase();
    if (pk.includes("IMMIGRATION")) return true;
    return ["GREEN_CARD", "CITIZENSHIP", "TPS", "FAMILY_PETITION", "ASYLUM", "OTHER_IMMIGRATION", "H1B", "I130", "I485"].includes(ct);
  };
  const immiMattersCount = (matters ?? []).filter((m: any) => isMatterOpen(m) && isImmiMatter(m)).length;
  const injuryMattersCount = (matters ?? []).filter((m: any) => isMatterOpen(m) && isInjuryMatter(m)).length;

  const pendingDocsCount =
    activeSeenSection === "/app/documents"
      ? 0
      : (documents ?? []).filter(
          (d: any) =>
            (d.status === "PENDING" || d.status === "IN_REVIEW") &&
            isArrivedAfter(d.created_at || d.updated_at, navLastSeen["/app/documents"])
        ).length;

  const overdueTasksCount =
    activeSeenSection === "/app/tasks"
      ? 0
      : (tasks ?? []).filter(
          (t: any) =>
            !t.completed &&
            t.status !== "DONE" &&
            t.status !== "COMPLETED" &&
            (t.status === "OVERDUE" || (t.due_date && new Date(t.due_date).getTime() < Date.now())) &&
            isArrivedAfter(t.created_at || t.updated_at, navLastSeen["/app/tasks"])
        ).length;

  const messagesLastSeen = navLastSeen["/app/messages"] || 0;
  const unreadMessagesCount =
    activeSeenSection === "/app/messages"
      ? 0
      : (threads ?? []).reduce((acc: number, t: any) => {
          if (Array.isArray(t.messages)) {
            const newUnread = t.messages.filter(
              (m: any) =>
                m.sender_type === "CLIENT" &&
                !m.read_at &&
                isArrivedAfter(m.created_at, messagesLastSeen)
            ).length;
            return acc + newUnread;
          }
          if (typeof t.unread_count === "number" && t.unread_count > 0) {
            return isArrivedAfter(t.updated_at, messagesLastSeen) ? acc + t.unread_count : acc;
          }
          return acc;
        }, 0);

  const newAppointmentsCount =
    activeSeenSection === "/app/appointments"
      ? 0
      : Math.max(0, (stats?.todayAppointments ?? 0) - (navLastSeen["/app/appointments_count"] ?? 0));

  const isItemActive = (url: string) => {
    if (url.includes("?")) {
      return fullPath === url;
    }
    if (url === "/app") return pathname === "/app";
    if (url === "/app/injury") return pathname === "/app/injury";
    if (url === "/app/settings") return pathname === "/app/settings";
    if (url === "/app/matters") {
      return pathname === "/app/matters" && !search.includes("practice=");
    }
    return pathname === url || pathname.startsWith(`${url}/`);
  };

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild className="!h-auto px-2 py-2 hover:bg-transparent">
              <NavLink to="/app" className="flex items-center justify-start w-full">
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
        {navGroups.map((group) => {
          if (!group.items.length) return null;
          return (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel className="text-xs font-semibold tracking-wider uppercase text-muted-foreground/70">
                {group.label}
              </SidebarGroupLabel>
              <SidebarMenu>
                {(() => {
                  const getItemBadge = (item: any) => {
                    let badgeValue = 0;
                    let isRed = false;
                    if (item.url === "/app/leads") {
                      badgeValue = newLeadsCount;
                      isRed = true;
                    } else if (
                      item.title === "Immigration Cases" ||
                      item.title === "Immigration Matters" ||
                      item.title === "Immigration Law"
                    ) {
                      badgeValue = immiMattersCount;
                    } else if (
                      item.title === "Injury Cases" ||
                      item.title === "Personal Injury Matters" ||
                      item.title === "Personal Injury"
                    ) {
                      badgeValue = injuryMattersCount;
                    } else if (item.url === "/app/documents") {
                      badgeValue = pendingDocsCount;
                    } else if (item.url === "/app/tasks") {
                      badgeValue = overdueTasksCount;
                      isRed = true;
                    } else if (item.url === "/app/messages") {
                      badgeValue = unreadMessagesCount;
                    } else if (item.url === "/app/appointments") {
                      badgeValue = newAppointmentsCount;
                    } else if (item.pendingKey && stats) {
                      badgeValue = stats[item.pendingKey] ?? 0;
                      isRed = item.pendingKey === "openTasks";
                    }
                    return { badgeValue, isRed };
                  };

                  if (group.label === "Practice Areas") {
                    const bundled: { parent: any; children: any[] }[] = [];
                    group.items.forEach((it) => {
                      if (!it.isSubItem) {
                        bundled.push({ parent: it, children: [] });
                      } else if (bundled.length > 0) {
                        bundled[bundled.length - 1].children.push(it);
                      }
                    });

                    return bundled.map(({ parent, children }) => {
                      const parentActive = isItemActive(parent.url);
                      const childActive = children.some((c) => isItemActive(c.url));
                      const isOpen = openPracticeGroups[parent.title] ?? childActive;
                      const { badgeValue, isRed } = getItemBadge(parent);

                      return (
                        <div key={parent.title} className="space-y-0.5">
                          <SidebarMenuItem>
                            <div className="flex items-center w-full gap-0.5">
                              <SidebarMenuButton
                                asChild
                                isActive={parentActive}
                                tooltip={parent.title}
                                className={cn(
                                  "relative transition-all duration-200 group/nav rounded-xl flex-1",
                                  parentActive && "bg-sidebar-accent font-semibold text-amber-700 dark:text-amber-400 shadow-xs"
                                )}
                              >
                                <NavLink to={parent.url} className="flex items-center gap-2.5 w-full">
                                  {parentActive && (
                                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]" />
                                  )}
                                  {parent.colorDot ? (
                                    <span
                                      className="size-2 rounded-full shrink-0 shadow-sm"
                                      style={{ backgroundColor: parent.colorDot }}
                                    />
                                  ) : (
                                    <parent.icon className="size-4 shrink-0" />
                                  )}
                                  <span className="truncate">{parent.title}</span>
                                  {badgeValue > 0 && (
                                    <span
                                      className={cn(
                                        "ml-auto text-[10px] font-bold rounded-full px-1.5 py-0.5 shrink-0 flex items-center justify-center min-w-4 h-4 leading-none",
                                        isRed
                                          ? "bg-[#f43f5e] text-white shadow-xs"
                                          : "bg-slate-200 text-slate-700 dark:bg-raised dark:text-muted-foreground border border-slate-300/80 dark:border-border/60"
                                      )}
                                    >
                                      {badgeValue}
                                    </span>
                                  )}
                                </NavLink>
                              </SidebarMenuButton>
                              {children.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => togglePracticeGroup(parent.title)}
                                  aria-label={`Toggle ${parent.title} menu`}
                                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors shrink-0"
                                >
                                  <ChevronRight
                                    className={cn("size-3.5 transition-transform duration-150", isOpen && "rotate-90")}
                                  />
                                </button>
                              )}
                            </div>
                          </SidebarMenuItem>
                          {isOpen &&
                            children.map((child) => {
                              const cActive = isItemActive(child.url);
                              const cBadge = getItemBadge(child);
                              return (
                                <SidebarMenuItem key={child.title}>
                                  <SidebarMenuButton
                                    asChild
                                    isActive={cActive}
                                    tooltip={child.title}
                                    className={cn(
                                      "relative transition-all duration-200 group/nav rounded-xl",
                                      cActive && "bg-sidebar-accent font-semibold text-amber-700 dark:text-amber-400 shadow-xs"
                                    )}
                                  >
                                    <NavLink to={child.url} className="flex items-center gap-2.5 w-full pl-4 text-xs">
                                      <child.icon className={cn("size-3.5 shrink-0", cActive ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")} />
                                      <span className="truncate">{child.title}</span>
                                      {cBadge.badgeValue > 0 && (
                                        <span className="ml-auto text-[10px] font-bold rounded-full px-1.5 py-0.5 shrink-0 flex items-center justify-center min-w-4 h-4 leading-none bg-slate-200 text-slate-700 dark:bg-raised dark:text-muted-foreground">
                                          {cBadge.badgeValue}
                                        </span>
                                      )}
                                    </NavLink>
                                  </SidebarMenuButton>
                                </SidebarMenuItem>
                              );
                            })}
                        </div>
                      );
                    });
                  }

                  return group.items.map((item) => {
                    const { badgeValue, isRed } = getItemBadge(item);
                    const active = isItemActive(item.url);

                    return (
                      <SidebarMenuItem key={item.title}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={item.title}
                          className={cn(
                            "relative transition-all duration-200 group/nav rounded-xl",
                            active && "bg-sidebar-accent font-semibold text-amber-700 dark:text-amber-400 shadow-xs"
                          )}
                        >
                          <NavLink to={item.url} className={cn("flex items-center gap-2.5 w-full", item.isSubItem && "pl-2")}>
                            {active && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]" />
                            )}
                            {item.colorDot ? (
                              <span
                                className="size-2 rounded-full shrink-0 shadow-sm"
                                style={{ backgroundColor: item.colorDot }}
                              />
                            ) : (
                              <item.icon className={cn("size-4 shrink-0 transition-colors", active ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground group-hover/nav:text-foreground")} />
                            )}
                            <span className="truncate">{item.title}</span>
                            {badgeValue > 0 && (
                              <span
                                className={cn(
                                  "ml-auto text-[10px] font-bold rounded-full px-1.5 py-0.5 shrink-0 flex items-center justify-center min-w-4 h-4 leading-none",
                                  isRed
                                    ? "bg-[#f43f5e] text-white shadow-xs"
                                    : "bg-slate-200 text-slate-700 dark:bg-raised dark:text-muted-foreground border border-slate-300/80 dark:border-border/60"
                                )}
                              >
                                {badgeValue}
                              </span>
                            )}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  });
                })()}
              </SidebarMenu>
            </SidebarGroup>
          );
        })}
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
                    {effectiveUser?.avatar_url ? (
                      <img
                        src={resolveAvatarUrl(effectiveUser.avatar_url) || effectiveUser.avatar_url}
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
                      {footerSubtitle}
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
                      {effectiveUser?.email}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => navigate("/app/settings")}>
                    <Settings />
                    Settings
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => navigate("/")}>
                    <ExternalLink />
                    View public site
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={toggleTheme}>
                    {theme === "dark" ? <Sun /> : <Moon />}
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={onSignOut}
                  onClick={onSignOut}
                  className="text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <LogOut />
                  Log out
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

const StaffLayout = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { theme } = useUIStore();
  const { data: suiteConfig } = useSuiteConfiguration();
  const [togglesVersion, setTogglesVersion] = useState(0);

  useEffect(() => {
    const handleTogglesChange = () => {
      setTogglesVersion((v) => v + 1);
    };
    window.addEventListener("serawit:practice-toggles-changed", handleTogglesChange);
    window.addEventListener("storage", handleTogglesChange);
    return () => {
      window.removeEventListener("serawit:practice-toggles-changed", handleTogglesChange);
      window.removeEventListener("storage", handleTogglesChange);
    };
  }, []);

  const allBackendAreas = useMemo(() => {
    return suiteConfig?.areas ?? [];
  }, [suiteConfig?.areas]);

  const effectiveUser = user;
  const navGroups = useMemo(() => {
    return buildStaffNavGroups(allBackendAreas, effectiveUser);
  }, [allBackendAreas, togglesVersion, effectiveUser]);

  // Scope dark mode & dashboard tokens onto document.body & document.documentElement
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

  const handleSignOut = async () => {
    await signOut();
    navigate("/sign-in?tab=staff", { replace: true });
  };

  return (
    <SidebarProvider className="min-w-0 max-w-full overflow-x-hidden">
      <StaffAppSidebar
        navGroups={navGroups}
        effectiveUser={effectiveUser}
        onSignOut={handleSignOut}
      />
      <SidebarInset className="min-w-0 max-w-full overflow-x-hidden">
        <SiteHeader navGroups={navGroups} />
        <main className="flex flex-1 flex-col min-w-0 w-full max-w-full p-4 md:p-6 lg:p-8 overflow-x-hidden">
          <Outlet />
        </main>
      </SidebarInset>
      <CommandMenu navGroups={navGroups} />
    </SidebarProvider>
  );
};

export default StaffLayout;
