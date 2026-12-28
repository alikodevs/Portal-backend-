import {
  LayoutDashboard,
  Users,
  Briefcase,
  SlidersHorizontal,
  FileText,
  Calendar,
  DollarSign,
  BookOpen,
  Settings,
  Scale,
  UserPlus,
  MessageSquare,
  Columns3,
  UserCog,
  Hexagon,
  CircleDot,
  type LucideIcon,
} from "lucide-react";
import { hasPermission, isSuperAdmin } from "@/lib/permissions";

import {
  CANONICAL_PRACTICES,
  CANONICAL_PRACTICE_LIST,
  normalizePracticeKey,
  getPracticeColor,
  formatPracticeCasesTitle,
  type CanonicalPracticeKey,
} from "@/lib/practiceRegistry";

export type StaffNavItem = {
  icon: LucideIcon;
  title: string;
  url: string;
  colorDot?: string;
  isSubItem?: boolean;
  pendingKey?: "openTasks" | "pendingDocs" | "newLeads" | "todayAppointments";
};

export type StaffNavGroup = {
  label: string;
  items: StaffNavItem[];
};

const CORE_OVERVIEW_GROUP: StaffNavGroup = {
  label: "Overview",
  items: [
    { icon: LayoutDashboard, title: "Dashboard", url: "/app" },
    { icon: UserPlus, title: "Leads & Consultations", url: "/app/leads", pendingKey: "newLeads" },
    { icon: Users, title: "Clients", url: "/app/clients" },
    { icon: UserCog, title: "Team & Assignments", url: "/app/employees" },
  ],
};

const OPERATIONS_GROUP: StaffNavGroup = {
  label: "Operations",
  items: [
    { icon: Briefcase, title: "All Matters", url: "/app/matters" },
    { icon: FileText, title: "Documents", url: "/app/documents", pendingKey: "pendingDocs" },
    { icon: SlidersHorizontal, title: "Tasks & Deadlines", url: "/app/tasks", pendingKey: "openTasks" },
    { icon: Calendar, title: "Appointments", url: "/app/appointments", pendingKey: "todayAppointments" },
    { icon: MessageSquare, title: "Messages", url: "/app/messages" },
    { icon: DollarSign, title: "Billing & Invoices", url: "/app/billing" },
  ],
};

const ADMINISTRATION_GROUP: StaffNavGroup = {
  label: "Administration",
  items: [
    { icon: Scale, title: "Practice & Matter Types", url: "/app/settings/practice" },
    { icon: Hexagon, title: "Audit Logs", url: "/app/audit" },
    { icon: Settings, title: "Settings", url: "/app/settings" },
  ],
};

export const PRACTICE_DOT_COLORS: Record<string, string> = {
  immigration: "#0EA5E9",
  personal_injury: "#F43F5E",
  injury: "#F43F5E",
  family: "#8B5CF6",
  criminal: "#64748B",
  business: "#4F46E5",
  real_estate: "#10B981",
  estate_planning: "#F59E0B",
  employment: "#F97316",
};

export interface PracticeAreaNavConfig {
  key: string;
  aliases: string[];
  title: string;
  dashboardUrl: string;
  casesUrl: string;
  casesTitle?: string;
  colorDot: string;
  defaultEnabled: boolean;
  extraSubItems?: StaffNavItem[];
}

export const KNOWN_PRACTICE_AREAS: PracticeAreaNavConfig[] = CANONICAL_PRACTICE_LIST.map((p) => ({
  key: p.key,
  aliases: p.aliases,
  title: p.name,
  dashboardUrl: `/app/practice/${p.key}`,
  casesUrl: `/app/matters?practice=${p.key}`,
  casesTitle: p.casesTitle,
  colorDot: p.color,
  defaultEnabled: p.defaultEnabled,
  extraSubItems:
    p.key === "immigration"
      ? [
          {
            icon: BookOpen,
            title: "USCIS Forms",
            url: "/app/uscis-forms",
            isSubItem: true,
          },
        ]
      : undefined,
}));

export function getEnabledPracticeAreas(
  allBackendAreas: { id?: string; key?: string; name?: string; enabled?: boolean }[] = []
): PracticeAreaNavConfig[] {
  let localToggles: Record<string, boolean> | null = null;
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem("serawit_practice_toggles");
      if (stored) {
        localToggles = JSON.parse(stored);
      }
    } catch {
      localToggles = null;
    }
  }

  const isAreaEnabled = (def: PracticeAreaNavConfig) => {
    // 1. Check if backend areas are loaded and explicitly enabled
    if (Array.isArray(allBackendAreas) && allBackendAreas.length > 0) {
      const match = allBackendAreas.find((a) => {
        const ak = a.key?.toLowerCase();
        const aid = a.id?.toLowerCase();
        const aname = a.name?.toLowerCase() ?? "";
        return (
          (ak && def.aliases.includes(ak)) ||
          (aid && def.aliases.includes(aid)) ||
          def.aliases.some((al) => aname.includes(al.replace(/_/g, " ")))
        );
      });
      if (match) {
        // Database configuration is authoritative once loaded
        if (typeof match.enabled === "boolean") {
          return match.enabled;
        }
        return Boolean(match.enabled !== false);
      }
    }

    // 2. Manual user toggle in localStorage
    if (localToggles) {
      for (const alias of def.aliases) {
        if (typeof localToggles[alias] === "boolean") {
          return localToggles[alias];
        }
      }
    }

    // 3. Fallback default
    return def.defaultEnabled;
  };

  return KNOWN_PRACTICE_AREAS.filter(isAreaEnabled);
}

export function buildStaffNavGroups(
  allBackendAreas: { id?: string; key?: string; name?: string; enabled?: boolean }[] = [],
  currentUser?: { role?: string; permissions?: string[]; department?: string | null } | null
): StaffNavGroup[] {
  let localToggles: Record<string, boolean> | null = null;
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem("serawit_practice_toggles");
      if (stored) {
        localToggles = JSON.parse(stored);
      }
    } catch {
      localToggles = null;
    }
  }

  const isSuper = isSuperAdmin(currentUser);
  const canManageTeam = isSuper || hasPermission(currentUser, "manage_team");
  const canViewLeads = isSuper || hasPermission(currentUser, "view_leads");
  const canViewBilling = isSuper || hasPermission(currentUser, "manage_billing");
  const canManagePractice = isSuper || hasPermission(currentUser, "manage_practice_settings");
  const canViewAudit = isSuper || hasPermission(currentUser, "view_audit_logs");
  const canViewAllMatters = isSuper || hasPermission(currentUser, "view_all_matters");
  const canManageMatters = isSuper || hasPermission(currentUser, "manage_matters");
  const canAccessMatters = canViewAllMatters || canManageMatters;
  const canViewClients = isSuper || hasPermission(currentUser, "view_all_clients");
  const canManageAppointments = isSuper || hasPermission(currentUser, "manage_appointments");
  const canManageDocuments = isSuper || hasPermission(currentUser, "manage_documents");
  const canManageTasks = isSuper || hasPermission(currentUser, "manage_tasks");
  const canSendMessages = isSuper || hasPermission(currentUser, "send_messages");
  const canManageSettings = isSuper || hasPermission(currentUser, "manage_settings");

  const overviewGroup: StaffNavGroup = {
    label: "Overview",
    items: [
      { icon: LayoutDashboard, title: "Dashboard", url: "/app" },
      ...(canViewLeads ? [{ icon: UserPlus, title: "Leads & Consultations", url: "/app/leads", pendingKey: "newLeads" as const }] : []),
      ...(canViewClients ? [{ icon: Users, title: "Clients", url: "/app/clients" }] : []),
      ...(canManageTeam ? [{ icon: UserCog, title: "Team & Assignments", url: "/app/employees" }] : []),
    ],
  };

  const operationsGroup: StaffNavGroup = {
    label: "Operations",
    items: [
      ...(canAccessMatters ? [{ icon: Briefcase, title: canViewAllMatters ? "All Matters" : "My Matters", url: "/app/matters" }] : []),
      ...(canManageDocuments ? [{ icon: FileText, title: "Documents", url: "/app/documents", pendingKey: "pendingDocs" as const }] : []),
      ...(canManageTasks ? [{ icon: SlidersHorizontal, title: "Tasks & Deadlines", url: "/app/tasks", pendingKey: "openTasks" as const }] : []),
      ...(canManageAppointments ? [{ icon: Calendar, title: "Appointments", url: "/app/appointments", pendingKey: "todayAppointments" as const }] : []),
      ...(canSendMessages ? [{ icon: MessageSquare, title: "Messages", url: "/app/messages" }] : []),
      ...(canViewBilling ? [{ icon: DollarSign, title: "Billing & Invoices", url: "/app/billing" }] : []),
    ],
  };

  const adminItems: StaffNavItem[] = [
    ...(canManagePractice ? [{ icon: Scale, title: "Practice & Matter Types", url: "/app/settings/practice" }] : []),
    ...(canViewAudit ? [{ icon: Hexagon, title: "Audit Logs", url: "/app/audit" }] : []),
    ...(canManageSettings ? [{ icon: Settings, title: "Settings", url: "/app/settings" }] : []),
  ];

  const adminGroup: StaffNavGroup = {
    label: "Administration",
    items: adminItems,
  };

  const enabledStandard = getEnabledPracticeAreas(allBackendAreas);
  const practiceItems: StaffNavItem[] = [];

  // Scoping practice areas to employee's assigned department/practice
  const userDept = (currentUser as any)?.department?.toLowerCase()?.trim();
  const allowedPracticeKeys =
    userDept && userDept !== "all" && userDept !== "general"
      ? userDept.split(/[,/|]/).map((s: string) => s.trim().toLowerCase().replace(/-/g, "_"))
      : null;

  const relevantStandard =
    isSuper || !allowedPracticeKeys || allowedPracticeKeys.length === 0
      ? enabledStandard
      : KNOWN_PRACTICE_AREAS.filter((def) => {
          return (
            allowedPracticeKeys.includes(def.key) ||
            def.aliases.some((al) => allowedPracticeKeys.includes(al)) ||
            allowedPracticeKeys.some((k: string) => def.key.includes(k) || k.includes(def.key))
          );
        });

  // Render practice areas only if staff has matter access
  if (canAccessMatters) {
    for (const def of relevantStandard) {
      practiceItems.push({
        icon: CircleDot,
        title: def.title,
        url: def.dashboardUrl,
        colorDot: def.colorDot,
      });
      practiceItems.push({
        icon: Columns3,
        title: def.casesTitle || `${def.title} Matters`,
        url: def.casesUrl,
        isSubItem: true,
      });
      if (def.extraSubItems) {
        practiceItems.push(...def.extraSubItems);
      }
    }

    // Dynamic custom practice areas from backend if any (not in standard registry)
    if (isSuper && Array.isArray(allBackendAreas) && allBackendAreas.length > 0) {
      for (const a of allBackendAreas) {
        const ak = a.key?.toLowerCase() ?? "";
        const isKnown = KNOWN_PRACTICE_AREAS.some((k) => k.aliases.includes(ak));
        if (!isKnown && ak) {
          let active = a.enabled !== false;
          if (localToggles && typeof localToggles[ak] === "boolean") {
            active = localToggles[ak];
          }
          if (active) {
            practiceItems.push(
              {
                icon: CircleDot,
                title: a.name || ak,
                url: `/app/practice/${a.key}`,
                colorDot: "#A78BFA",
              },
              {
                icon: Columns3,
                title: `${a.name || ak} Matters`,
                url: `/app/matters?practice=${a.key}`,
                isSubItem: true,
              }
            );
          }
        }
      }
    }
  }

  const groups: StaffNavGroup[] = [overviewGroup];

  if (practiceItems.length > 0) {
    groups.push({
      label: "Practice Areas",
      items: practiceItems,
    });
  }

  if (operationsGroup.items.length > 0) {
    groups.push(operationsGroup);
  }

  if (adminItems.length > 0) {
    groups.push(adminGroup);
  }

  return groups;
}

export function findStaffNavItem(pathname: string, search: string, groups: StaffNavGroup[]) {
  const full = `${pathname}${search}`;
  // 1. Exact match with query parameters first (e.g. /app/matters?practice=immigration)
  for (const group of groups) {
    for (const item of group.items) {
      if (item.url === full) {
        return { group: group.label, title: item.title, url: item.url };
      }
    }
  }
  // 2. Strict exact match without query
  for (const group of groups) {
    for (const item of group.items) {
      if (item.url === pathname) {
        return { group: group.label, title: item.title, url: item.url };
      }
    }
  }
  // 3. Prefix match (ignoring query strings on both sides) only if not root or query-specific
  for (const group of groups) {
    for (const item of group.items) {
      const cleanUrl = item.url.split("?")[0];
      if (cleanUrl === "/app") {
        if (pathname === "/app") return { group: group.label, title: item.title, url: item.url };
        continue;
      }
      if (cleanUrl === "/app/matters" && search.includes("practice=")) {
        // Skip generic "All Matters" if search has practice
        continue;
      }
      if (pathname === cleanUrl || pathname.startsWith(`${cleanUrl}/`)) {
        return { group: group.label, title: item.title, url: item.url };
      }
    }
  }

  // 4. Fallback for dynamic query routes, switched-off practice boards, or detail pages (Task 18)
  if (pathname === "/app/matters" && search.includes("practice=")) {
    const params = new URLSearchParams(search);
    const pKey = params.get("practice");
    const practiceTitle = formatPracticeCasesTitle(pKey);
    return {
      group: "Practice Areas",
      title: practiceTitle,
      url: full,
    };
  }
  if (pathname.startsWith("/app/matters/")) {
    return {
      group: "Operations",
      title: "Matter Detail",
      url: pathname,
    };
  }
  if (pathname === "/app/injury" || pathname.startsWith("/app/injury/")) {
    return {
      group: "Practice Areas",
      title: "Personal Injury Matters",
      url: "/app/matters?practice=personal_injury",
    };
  }
  if (pathname === "/app/settings") {
    return {
      group: "Configuration",
      title: "Practice & Matter Types",
      url: "/app/settings",
    };
  }
  if (pathname === "/app/uscis-forms") {
    return {
      group: "Legal Tools",
      title: "USCIS Forms Library",
      url: "/app/uscis-forms",
    };
  }

  return null;
}
