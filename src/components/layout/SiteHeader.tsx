import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Moon, Search, Sun } from "lucide-react";
import { useUIStore } from "@/stores/useUIStore";
import { useAuth } from "@/hooks/useAuth";
import { useTenant } from "@/contexts/TenantContext";
import { useRealtimeNotifications } from "@/hooks/useRealtimeNotifications";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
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
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { findStaffNavItem, type StaffNavGroup } from "./staff-nav-config";

export function SiteHeader({ navGroups }: { navGroups: StaffNavGroup[] }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { branding } = useTenant();
  const { theme, toggleTheme, setSearchModalOpen } = useUIStore();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useRealtimeNotifications(
    user?.id,
    "staff"
  );

  const current = findStaffNavItem(pathname, search, navGroups);

  useEffect(() => {
    const firmName = branding.firm_name || "Practice Portal";
    document.title = current?.title ? `${current.title} · ${firmName}` : firmName;
  }, [current?.title, branding.firm_name]);

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:rounded-t-xl">
      <div className="flex w-full items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 h-4" />
        <Breadcrumb>
          <BreadcrumbList>
            {current ? (
              <>
                <BreadcrumbItem className="hidden md:block text-muted-foreground">
                  {current.group}
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>{current.title}</BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : (
              <BreadcrumbItem>
                <BreadcrumbPage>{branding.firm_name}</BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </BreadcrumbList>
        </Breadcrumb>

        <div className="ml-auto flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            className="hidden h-9 w-64 md:w-80 justify-start gap-2.5 rounded-xl border-border/70 bg-raised/50 px-3.5 font-normal text-muted-foreground hover:bg-raised transition-colors sm:flex"
            onClick={() => setSearchModalOpen(true)}
          >
            <Search className="h-3.5 w-3.5 shrink-0 opacity-70" />
            <span className="truncate text-xs">Search clients, matters, documents...</span>
            <kbd className="pointer-events-none ml-auto rounded-md border border-border/60 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground shadow-xs">
              ⌘K
            </kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 sm:hidden"
            onClick={() => setSearchModalOpen(true)}
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </Button>

          {/* Notifications */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative h-9 w-9 rounded-xl" aria-label="Notifications">
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f43f5e] px-1 text-[10px] font-bold text-white shadow-xs">
                    {unreadCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <div className="flex items-center justify-between px-3 py-2">
                <DropdownMenuLabel className="p-0 text-sm">Notifications</DropdownMenuLabel>
                {unreadCount > 0 && (
                  <Button variant="ghost" size="sm" className="h-auto px-2 py-1 text-xs" onClick={markAllAsRead}>
                    Mark all read
                  </Button>
                )}
              </div>
              <DropdownMenuSeparator />
              <div className="max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="p-4 text-center text-xs text-muted-foreground">No notifications yet</p>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <DropdownMenuItem
                      key={n.id}
                      onSelect={() => {
                        markAsRead(n.id);
                        if (n.link) navigate(n.link);
                      }}
                      className="flex flex-col items-start gap-1 py-2.5"
                    >
                      <span className={n.read ? "text-xs font-normal" : "text-xs font-semibold"}>
                        {n.title}
                      </span>
                      <span className="text-[11px] text-muted-foreground line-clamp-1">
                        {n.description} · {format(n.timestamp, "MMM d, h:mm a")}
                      </span>
                    </DropdownMenuItem>
                  ))
                )}
              </div>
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
  );
}

