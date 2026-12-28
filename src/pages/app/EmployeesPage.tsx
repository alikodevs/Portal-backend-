import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Users, Key, Plus, MoreHorizontal, Sparkles, Copy, Check, Eye, EyeOff,
  UserPlus, Mail, Phone, Briefcase, ShieldCheck, Trash2, Edit2, Search, CheckSquare, Square
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DataTablePagination } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  useDeleteEmployee,
  useSetEmployeeCredentials,
  useSendEmployeeCredentials,
  useAllAssignments,
  useAssignCasesToEmployee,
  Employee,
  EmployeeRole,
  AssignmentRole,
  employeeRoleLabels,
  assignmentRoleLabels,
} from "@/hooks/useEmployees";
import { useMatters } from "@/hooks/useStaffData";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  type PermissionKey,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ROLE_COLOR_CONFIG: Record<string, { headerBg: string; avatarBg: string; badgeStyle: string; dot: string; progressColor: string }> = {
  ATTORNEY: {
    headerBg: "bg-[#f59e0b]",
    avatarBg: "bg-[#f59e0b] text-slate-950",
    badgeStyle: "bg-purple-500/15 text-purple-800 dark:text-purple-400 border-purple-500/30",
    dot: "bg-purple-400",
    progressColor: "bg-[#f59e0b]",
  },
  ADMIN: {
    headerBg: "bg-[#f59e0b]",
    avatarBg: "bg-[#f59e0b] text-slate-950",
    badgeStyle: "bg-purple-500/15 text-purple-800 dark:text-purple-400 border-purple-500/30",
    dot: "bg-purple-400",
    progressColor: "bg-[#f59e0b]",
  },
  SUPER_ADMIN: {
    headerBg: "bg-[#f59e0b]",
    avatarBg: "bg-[#f59e0b] text-slate-950",
    badgeStyle: "bg-purple-500/15 text-purple-800 dark:text-purple-400 border-purple-500/30",
    dot: "bg-purple-400",
    progressColor: "bg-[#f59e0b]",
  },
  ASSOCIATE: {
    headerBg: "bg-[#6366f1]",
    avatarBg: "bg-[#6366f1] text-white",
    badgeStyle: "bg-indigo-500/15 text-indigo-800 dark:text-indigo-400 border-indigo-500/30",
    dot: "bg-indigo-400",
    progressColor: "bg-[#10b981]",
  },
  PARALEGAL: {
    headerBg: "bg-[#10b981]",
    avatarBg: "bg-[#10b981] text-white",
    badgeStyle: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border-emerald-500/30",
    dot: "bg-emerald-400",
    progressColor: "bg-[#f43f5e]",
  },
  CASE_MANAGER: {
    headerBg: "bg-[#0ea5e9]",
    avatarBg: "bg-[#0ea5e9] text-white",
    badgeStyle: "bg-sky-500/15 text-sky-800 dark:text-sky-400 border-sky-500/30",
    dot: "bg-sky-400",
    progressColor: "bg-[#0ea5e9]",
  },
  INTAKE_SPECIALIST: {
    headerBg: "bg-[#f43f5e]",
    avatarBg: "bg-[#f43f5e] text-white",
    badgeStyle: "bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/30",
    dot: "bg-amber-400",
    progressColor: "bg-[#10b981]",
  },
  BILLING_STAFF: {
    headerBg: "bg-[#8b5cf6]",
    avatarBg: "bg-[#8b5cf6] text-white",
    badgeStyle: "bg-purple-500/15 text-purple-400 border-purple-500/30",
    dot: "bg-purple-400",
    progressColor: "bg-[#8b5cf6]",
  },
};

function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%";
  let pwd = "";
  for (let i = 0; i < 12; i++) {
    pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pwd;
}

const formatPracticeLabel = (deptKey: string) => {
  const map: Record<string, string> = {
    all: "All Practices",
    immigration: "Immigration Law",
    personal_injury: "Personal Injury",
    injury: "Personal Injury",
    family_law: "Family Law",
    family: "Family Law",
    criminal_defense: "Criminal Defense",
    criminal: "Criminal Defense",
    business_corporate: "Business & Corporate",
    business: "Business & Corporate",
    real_estate: "Real Estate",
    estate_planning: "Estate Planning",
    employment_law: "Employment Law",
  };
  return map[deptKey.toLowerCase()] || deptKey.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

const DEPARTMENT_OPTIONS = [
  { value: "all", label: "All Practices / Firm-wide" },
  { value: "immigration", label: "Immigration Law" },
  { value: "personal_injury", label: "Personal Injury" },
  { value: "family_law", label: "Family Law" },
  { value: "criminal_defense", label: "Criminal Defense" },
  { value: "business_corporate", label: "Business & Corporate" },
  { value: "real_estate", label: "Real Estate" },
  { value: "estate_planning", label: "Estate Planning" },
  { value: "employment_law", label: "Employment Law" },
  { value: "immigration, family_law", label: "Immigration & Family Law" },
  { value: "personal_injury, criminal_defense", label: "Personal Injury & Criminal" },
];


export default function EmployeesPage() {
  const { data: employees = [], isLoading } = useEmployees();
  const { data: matters = [] } = useMatters();
  const { data: allAssignments = [] } = useAllAssignments();
  const createMut = useCreateEmployee();
  const updateMut = useUpdateEmployee();
  const deleteMut = useDeleteEmployee();
  const setCredsMut = useSetEmployeeCredentials();
  const sendCredsMut = useSendEmployeeCredentials();
  const { toast } = useToast();

  const [activeFilter, setActiveFilter] = useState<"all" | "admin" | "attorneys" | "paralegals" | "billing" | "support">("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [rolesMatrixOpen, setRolesMatrixOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    role: "PARALEGAL" as EmployeeRole,
    department: "",
    status: "active",
    permissions: (ROLE_DEFAULT_PERMISSIONS["PARALEGAL"] || []) as string[],
    createCredentials: true,
    password: "",
    portal_role: "PARALEGAL",
    notify_email: true,
  });

  const [credsTarget, setCredsTarget] = useState<Employee | null>(null);
  const [credsPassword, setCredsPassword] = useState("");
  const [credsRole, setCredsRole] = useState("PARALEGAL");
  const [credsPermissions, setCredsPermissions] = useState<string[]>([]);
  const [credsNotifyEmail, setCredsNotifyEmail] = useState(true);

  // Case Assignment State
  const assignCasesMut = useAssignCasesToEmployee();
  const [caseAssignTarget, setCaseAssignTarget] = useState<Employee | null>(null);
  const [selectedMatterIds, setSelectedMatterIds] = useState<string[]>([]);
  const [assignRole, setAssignRole] = useState<AssignmentRole>("PARALEGAL");
  const [caseSearchQuery, setCaseSearchQuery] = useState("");
  const [casePracticeFilter, setCasePracticeFilter] = useState("all");

  const openCaseAssign = (emp: Employee) => {
    setCaseAssignTarget(emp);
    setCaseSearchQuery("");
    setCasePracticeFilter("all");
    const defaultRole = (
      emp.role === "ATTORNEY" ? "ATTORNEY" :
      emp.role === "CASE_MANAGER" ? "CASE_MANAGER" :
      emp.role === "INTAKE_SPECIALIST" ? "INTAKE_SPECIALIST" :
      emp.role === "BILLING_STAFF" ? "BILLING_STAFF" :
      "PARALEGAL"
    ) as AssignmentRole;
    setAssignRole(defaultRole);
    const currentAssigned = (allAssignments || [])
      .filter((a) => a.employee_id === emp.id)
      .map((a) => a.matter_id);
    setSelectedMatterIds(currentAssigned);
  };

  const handleToggleMatterSelect = (matterId: string) => {
    setSelectedMatterIds((prev) =>
      prev.includes(matterId) ? prev.filter((id) => id !== matterId) : [...prev, matterId]
    );
  };

  const submitCaseAssignments = async () => {
    if (!caseAssignTarget) return;
    await assignCasesMut.mutateAsync({
      id: caseAssignTarget.id,
      matter_ids: selectedMatterIds,
      assignment_role: assignRole,
    });
    setCaseAssignTarget(null);
  };

  const handleRoleChange = (newRole: EmployeeRole) => {
    const defaults = ROLE_DEFAULT_PERMISSIONS[newRole] || [];
    setForm((prev) => ({
      ...prev,
      role: newRole,
      portal_role: newRole,
      permissions: [...defaults],
    }));
  };

  const togglePermission = (key: PermissionKey) => {
    setForm((prev) => {
      const exists = prev.permissions.includes(key);
      const updated = exists ? prev.permissions.filter((p) => p !== key) : [...prev.permissions, key];
      return { ...prev, permissions: updated };
    });
  };

  const applyRoleDefaults = (role: EmployeeRole) => {
    const defaults = ROLE_DEFAULT_PERMISSIONS[role] || [];
    setForm((prev) => ({
      ...prev,
      permissions: [...defaults],
    }));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      full_name: "",
      email: "",
      phone: "",
      role: "PARALEGAL",
      department: "",
      status: "active",
      permissions: [...(ROLE_DEFAULT_PERMISSIONS["PARALEGAL"] || [])],
      createCredentials: true,
      password: generatePassword(),
      portal_role: "PARALEGAL",
      notify_email: true,
    });
    setDialogOpen(true);
  };

  const openEdit = (e: Employee) => {
    setEditing(e);
    const existingPerms = Array.isArray(e.permissions) && e.permissions.length > 0
      ? e.permissions
      : [...(ROLE_DEFAULT_PERMISSIONS[e.role] || [])];

    setForm({
      full_name: e.full_name,
      email: e.email,
      phone: e.phone || "",
      role: e.role,
      department: e.department || "",
      status: e.status,
      permissions: existingPerms,
      createCredentials: false,
      password: "",
      portal_role: e.portal_role || e.role,
      notify_email: true,
    });
    setDialogOpen(true);
  };

  const submitEmployee = async () => {
    if (!form.full_name || !form.email) return;
    if (editing) {
      await updateMut.mutateAsync({
        id: editing.id,
        full_name: form.full_name,
        email: form.email,
        phone: form.phone,
        role: form.role,
        department: form.department,
        status: form.status,
        permissions: form.permissions,
        portal_role: form.portal_role,
        ...(form.createCredentials && form.password ? { password: form.password, notify_email: form.notify_email } : {}),
      } as any);
      toast({ title: "Employee & Permissions updated" });
    } else {
      await createMut.mutateAsync({
        full_name: form.full_name,
        email: form.email,
        phone: form.phone,
        role: form.role,
        department: form.department,
        status: form.status,
        permissions: form.permissions,
        portal_role: form.portal_role,
        ...(form.createCredentials && form.password ? { password: form.password, notify_email: form.notify_email } : {}),
      } as any);
      toast({ title: "Employee added successfully" });
    }
    setDialogOpen(false);
  };

  const handleDelete = async (emp: Employee) => {
    if (confirm(`Are you sure you want to remove ${emp.full_name}?`)) {
      await deleteMut.mutateAsync(emp.id);
      toast({ title: "Employee removed" });
    }
  };

  const submitCredentials = async () => {
    if (!credsTarget || !credsPassword) return;
    await setCredsMut.mutateAsync({
      id: credsTarget.id,
      password: credsPassword,
      role: credsRole,
      permissions: credsPermissions,
      notify_email: credsNotifyEmail,
    } as any);
    toast({
      title: "Portal login saved",
      description: `Account active for ${credsTarget.full_name}${credsNotifyEmail ? " and credentials emailed via SMTP." : "."}`,
    });
    setCredsTarget(null);
  };

  const isAdminAccount = (e: Employee) =>
    e.role === "ADMIN" || e.role === "SUPER_ADMIN" || e.portal_role === "SUPER_ADMIN";

  // Filter categorization matched to real roles
  const adminCount = employees.filter(isAdminAccount).length;
  const attorneysCount = employees.filter((e) => e.role === "ATTORNEY" || e.role === "ASSOCIATE").length;
  const paralegalsCount = employees.filter((e) => e.role === "PARALEGAL").length;
  const billingCount = employees.filter((e) => e.role === "BILLING_STAFF").length;
  const supportCount = employees.filter(
    (e) =>
      !isAdminAccount(e) &&
      e.role !== "ATTORNEY" &&
      e.role !== "ASSOCIATE" &&
      e.role !== "PARALEGAL" &&
      e.role !== "BILLING_STAFF"
  ).length;

  const filteredEmployees = employees.filter((e) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "admin") return isAdminAccount(e);
    if (activeFilter === "attorneys") return e.role === "ATTORNEY" || e.role === "ASSOCIATE";
    if (activeFilter === "paralegals") return e.role === "PARALEGAL";
    if (activeFilter === "billing") return e.role === "BILLING_STAFF";
    if (activeFilter === "support") {
      return (
        !isAdminAccount(e) &&
        e.role !== "ATTORNEY" &&
        e.role !== "ASSOCIATE" &&
        e.role !== "PARALEGAL" &&
        e.role !== "BILLING_STAFF"
      );
    }
    return true;
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);

  useEffect(() => {
    setPage(1);
  }, [activeFilter]);

  const paginatedEmployees = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredEmployees.slice(start, start + pageSize);
  }, [filteredEmployees, page, pageSize]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Top Header Card matching Screenshot 1 */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-2xl bg-teal-500 text-white flex items-center justify-center shadow-sm shrink-0">
            <Users className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Team &amp; Assignments
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Staff members, roles, practice permissions and case assignments
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            className="rounded-xl border-border bg-card text-foreground hover:bg-raised shadow-xs h-9 text-xs font-semibold px-3.5 flex items-center gap-1.5"
            onClick={() => setRolesMatrixOpen(true)}
          >
            <Key className="h-3.5 w-3.5 text-muted-foreground" />
            Roles &amp; permissions
          </Button>

          <Button
            className="btn-gold font-bold rounded-xl px-4 h-9 text-xs shadow-md flex items-center gap-1.5"
            onClick={openCreate}
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Add Employee
          </Button>
        </div>
      </div>

      {/* Filter Tabs matching Screenshot 1 */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { key: "all", label: `All · ${employees.length}` },
          { key: "admin", label: `Super Admin · ${adminCount}` },
          { key: "attorneys", label: `Attorneys · ${attorneysCount}` },
          { key: "paralegals", label: `Paralegals · ${paralegalsCount}` },
          { key: "billing", label: `Billing · ${billingCount}` },
          { key: "support", label: `Support · ${supportCount}` },
        ].map((tab) => {
          const active = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key as typeof activeFilter)}
              className={cn(
                "px-3.5 py-1.5 rounded-full text-xs font-bold transition shadow-xs whitespace-nowrap",
                active
                  ? "bg-[#f59e0b] text-slate-950 font-extrabold shadow-sm"
                  : "bg-card border border-border/80 text-muted-foreground hover:text-foreground hover:bg-raised"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Employees Grid matching Screenshot 1 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {paginatedEmployees.map((e, idx) => {
          const cfg = ROLE_COLOR_CONFIG[e.role] || ROLE_COLOR_CONFIG.CASE_MANAGER;
          const initials = e.full_name
            .split(" ")
            .filter(Boolean)
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "SA";

          const assignedMatterIds = new Set<string>();
          (e.assignments || []).forEach((a: any) => {
            if (a.matter_id) assignedMatterIds.add(a.matter_id);
          });
          (allAssignments || []).forEach((a) => {
            if (a.employee_id === e.id || (e.user_id && a.employee_id === e.user_id)) {
              assignedMatterIds.add(a.matter_id);
            }
          });
          (matters || []).forEach((m: any) => {
            if (
              m.assigned_to === e.id ||
              (e.user_id && m.assigned_to === e.user_id) ||
              m.attorney_id === e.id ||
              (e.user_id && m.attorney_id === e.user_id) ||
              (Array.isArray(m.assigned_staff_ids) &&
                (m.assigned_staff_ids.includes(e.id) || (e.user_id && m.assigned_staff_ids.includes(e.user_id))))
            ) {
              assignedMatterIds.add(m.id);
            }
          });
          const assignedCount = Math.max(assignedMatterIds.size, Number(e.assignments_count || 0));
          const workloadPct = assignedCount === 0 ? 0 : Math.min(100, Math.max(15, Math.round((assignedCount / 12) * 100)));

          // Derive practice tags from department or default
          const practices = e.department
            ? e.department
                .split(/[&,·]/)
                .map((p) => formatPracticeLabel(p.trim()))
                .filter(Boolean)
            : e.role === "ATTORNEY"
            ? ["Immigration Law", "Personal Injury"]
            : ["Immigration Law"];

          return (
            <Card
              key={e.id}
              className="rounded-2xl border border-border/70 bg-card overflow-hidden shadow-xs hover:shadow-md transition flex flex-col"
            >
              {/* Top Colored Banner Header */}
              <div className={cn("h-16 w-full relative p-3 flex items-start justify-end", cfg.headerBg)}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="size-7 rounded-lg bg-black/20 hover:bg-black/35 text-white flex items-center justify-center transition">
                      <MoreHorizontal className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="rounded-xl">
                    <DropdownMenuItem
                      onClick={() => openCaseAssign(e)}
                      className="text-xs font-semibold text-amber-500 hover:text-amber-400"
                    >
                      <Briefcase className="h-3.5 w-3.5 mr-2" />
                      Assign Cases ({assignedCount})
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openEdit(e)} className="text-xs">
                      <Edit2 className="h-3.5 w-3.5 mr-2" />
                      Edit Details &amp; Permissions
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        setCredsTarget(e);
                        setCredsPassword(generatePassword());
                        setCredsRole(e.portal_role || e.role);
                        setCredsPermissions(Array.isArray(e.permissions) ? e.permissions : [...(ROLE_DEFAULT_PERMISSIONS[e.role] || [])]);
                        setCredsNotifyEmail(true);
                      }}
                      className="text-xs"
                    >
                      <Key className="h-3.5 w-3.5 mr-2" />
                      Manage Portal Login
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        await sendCredsMut.mutateAsync({ id: e.id });
                      }}
                      disabled={sendCredsMut.isPending}
                      className="text-xs text-amber-500 hover:text-amber-400 font-medium cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5 mr-2 text-amber-500" />
                      Email Credentials (SMTP)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleDelete(e)} className="text-xs text-rose-500">
                      <Trash2 className="h-3.5 w-3.5 mr-2" />
                      Remove Employee
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Card Body */}
              <div className="p-5 pt-0 flex-1 flex flex-col justify-between">
                <div>
                  {/* Floating Initials Avatar */}
                  <div className="relative -mt-7 mb-3">
                    <div
                      className={cn(
                        "size-14 rounded-full flex items-center justify-center font-black text-sm ring-4 ring-card shadow-sm",
                        cfg.avatarBg
                      )}
                    >
                      {initials}
                    </div>
                  </div>

                  {/* Name and Role */}
                  <div>
                    <h3 className="font-extrabold text-base text-foreground tracking-tight">
                      {e.full_name}
                    </h3>
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs",
                          cfg.badgeStyle
                        )}
                      >
                        <span className={cn("size-1.5 rounded-full", cfg.dot)} />
                        {employeeRoleLabels[e.role] || e.role}
                      </span>

                      {/* Scoped Caseload vs Firm-wide badge */}
                      {isAdminAccount(e) || (Array.isArray(e.permissions) && e.permissions.includes("view_all_matters")) ? (
                        <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/30">
                          Firm-wide
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/30">
                          Assigned Only
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Practice & Permission Chips */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {practices.map((pr, pIdx) => (
                      <span
                        key={pIdx}
                        className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700/60"
                      >
                        {pr}
                      </span>
                    ))}
                    {Array.isArray(e.permissions) && e.permissions.includes("manage_billing") && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        Billing
                      </span>
                    )}
                    {Array.isArray(e.permissions) && e.permissions.includes("view_leads") && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/30">
                        Intake
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer: Workload & Progress Bar */}
                <div className="mt-5 pt-4 border-t border-border/50">
                  <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <span>Workload · {assignedCount} matters</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openCaseAssign(e)}
                      className="text-[11px] font-bold text-amber-500 hover:text-amber-400 hover:underline flex items-center gap-1 transition-colors"
                    >
                      <Briefcase className="size-3" />
                      Assign ({assignedCount})
                    </button>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn("h-full rounded-full transition-all duration-500", cfg.progressColor)}
                      style={{ width: `${workloadPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          );
        })}

        {/* Invite a team member Card matching Screenshot 1 */}
        <button
          onClick={openCreate}
          className="rounded-2xl border-2 border-dashed border-border/80 hover:border-amber-500/50 bg-card/40 hover:bg-card p-6 flex flex-col items-center justify-center text-center transition group min-h-[220px]"
        >
          <div className="size-12 rounded-2xl bg-[#f59e0b] text-slate-950 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform mb-3">
            <UserPlus className="h-6 w-6 stroke-[2.2]" />
          </div>
          <h4 className="font-extrabold text-sm text-foreground group-hover:text-amber-400 transition-colors">
            Invite a team member
          </h4>
          <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">
            Attorneys, paralegals or support staff
          </p>
        </button>
      </div>

      <div className="pt-2">
        <DataTablePagination
          currentPage={page}
          totalItems={filteredEmployees.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="team members"
        />
      </div>

      {/* Add / Edit Employee Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Employee Details & Permissions" : "Add New Employee"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update staff contact details, role, and granular access permissions."
                : "Enter member information, role, and provision access permissions."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Full Name *</Label>
              <Input
                placeholder="Jane Doe, Esq."
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Email *</Label>
                <Input
                  type="email"
                  placeholder="name@firm.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  placeholder="(206) 555-0100"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(v) => handleRoleChange(v as EmployeeRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(employeeRoleLabels).map(([key, label]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Department / Practices</Label>
                <Select
                  value={form.department || "all"}
                  onValueChange={(val) => setForm({ ...form, department: val })}
                >
                  <SelectTrigger className="rounded-xl bg-card border-border">
                    <SelectValue placeholder="Select practice department" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {DEPARTMENT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                    {form.department &&
                      !DEPARTMENT_OPTIONS.some((o) => o.value === form.department) && (
                        <SelectItem value={form.department}>
                          {formatPracticeLabel(form.department)}
                        </SelectItem>
                      )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Granular Permissions Section */}
            <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-foreground">Access Permissions &amp; Caseload Scope</h4>
                  <p className="text-[11px] text-muted-foreground">Manage visibility and module access for this employee</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-[11px] px-2.5 rounded-lg border-border/80 hover:bg-muted"
                  onClick={() => applyRoleDefaults(form.role)}
                >
                  Reset Defaults
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {ALL_PERMISSIONS.map((perm) => {
                  const checked = form.permissions.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={cn(
                        "flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition select-none",
                        checked
                          ? "bg-amber-500/10 border-amber-500/40 text-foreground"
                          : "bg-card/60 border-border/60 text-muted-foreground hover:bg-card hover:text-foreground"
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => togglePermission(perm.key)}
                        className="mt-0.5"
                      />
                      <div className="space-y-0.5 leading-tight">
                        <p className="font-semibold text-foreground text-xs">{perm.label}</p>
                        <p className="text-[10px] text-muted-foreground line-clamp-2">{perm.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-border p-3.5 bg-muted/20 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-foreground">
                    {editing ? "Reset / Update Portal Password" : "Create Staff Portal Login"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {editing
                      ? "Set a new password for this staff member to log in with"
                      : "Allows this employee to log in with email and password"}
                  </p>
                </div>
                <Switch
                  checked={form.createCredentials}
                  onCheckedChange={(v) => setForm({ ...form, createCredentials: v })}
                />
              </div>

              {form.createCredentials && (
                <div className="space-y-2 pt-2 border-t border-border/50">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">
                      {editing ? "New Password" : "Temporary Password"}
                    </Label>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, password: generatePassword() })}
                      className="text-[11px] text-amber-500 hover:text-amber-400 font-semibold flex items-center gap-1"
                    >
                      <Sparkles className="size-3" />
                      Auto-generate
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder={editing ? "Enter new password (min 6 chars)" : "Enter password or generate above"}
                      className="pr-10 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>

                  <label className="flex items-center gap-2 pt-1 text-xs cursor-pointer select-none text-muted-foreground hover:text-foreground">
                    <Checkbox
                      checked={form.notify_email}
                      onCheckedChange={(checked) => setForm({ ...form, notify_email: Boolean(checked) })}
                    />
                    <span className="flex items-center gap-1.5 font-medium">
                      <Mail className="size-3.5 text-amber-500" />
                      Send login credentials via email (SMTP) to {form.email || "employee"}
                    </span>
                  </label>
                </div>
              )}
            </div>

            <Button
              className="w-full btn-gold font-bold mt-2"
              onClick={submitEmployee}
              disabled={createMut.isPending || updateMut.isPending || !form.full_name || !form.email}
            >
              {editing ? "Save Changes & Permissions" : "Add Employee"}
            </Button>

          </div>
        </DialogContent>
      </Dialog>

      {/* Assign Cases Dialog */}
      <Dialog open={caseAssignTarget !== null} onOpenChange={(open) => !open && setCaseAssignTarget(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 pb-4 border-b border-border/70">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/30">
                <Briefcase className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-extrabold text-foreground">
                  Assign Cases · {caseAssignTarget?.full_name}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Select cases from firm matters. {caseAssignTarget?.full_name} ({caseAssignTarget ? employeeRoleLabels[caseAssignTarget.role] : ""}) will only see assigned cases in their dashboard and matters list.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 pt-4 flex-1 overflow-y-auto space-y-4">
            {/* Filters Row: Search + Practice Filter + Role selector */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5 relative">
                <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="Search case, client, filing #..."
                  value={caseSearchQuery}
                  onChange={(e) => setCaseSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-4">
                <Select value={casePracticeFilter} onValueChange={setCasePracticeFilter}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="All practices" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Practices</SelectItem>
                    <SelectItem value="immigration">Immigration Law</SelectItem>
                    <SelectItem value="injury">Personal Injury</SelectItem>
                    <SelectItem value="family">Family Law</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-3">
                <Select value={assignRole} onValueChange={(v) => setAssignRole(v as AssignmentRole)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Staff role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PARALEGAL">Paralegal</SelectItem>
                    <SelectItem value="ATTORNEY">Attorney</SelectItem>
                    <SelectItem value="CASE_MANAGER">Case Manager</SelectItem>
                    <SelectItem value="INTAKE_SPECIALIST">Intake</SelectItem>
                    <SelectItem value="BILLING_STAFF">Billing</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Quick action bar */}
            <div className="flex items-center justify-between text-xs px-1 text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="font-bold text-foreground">
                  {selectedMatterIds.length}
                </span>{" "}
                matters selected of {matters.length} total
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const filtered = matters.filter((m: any) => {
                      const clientName = m.client?.full_name || m.clients?.full_name || "";
                      const matchesSearch =
                        m.title.toLowerCase().includes(caseSearchQuery.toLowerCase()) ||
                        clientName.toLowerCase().includes(caseSearchQuery.toLowerCase()) ||
                        Boolean(m.filing_number && m.filing_number.toLowerCase().includes(caseSearchQuery.toLowerCase()));
                      const p = (m.practice_area || m.case_type || "").toLowerCase();
                      const matchesPractice =
                        casePracticeFilter === "all" ||
                        (casePracticeFilter === "immigration" && (p.includes("immigrat") || p.includes("green_card") || p.includes("asylum") || p.includes("citizenship") || p.includes("tps"))) ||
                        (casePracticeFilter === "injury" && (p.includes("injur") || p.includes("accident") || p.includes("malpractice"))) ||
                        (casePracticeFilter === "family" && (p.includes("family") || p.includes("divorce") || p.includes("custody")));
                      return matchesSearch && matchesPractice;
                    });
                    const ids = filtered.map((m) => m.id);
                    setSelectedMatterIds((prev) => Array.from(new Set([...prev, ...ids])));
                  }}
                  className="text-primary hover:underline font-semibold"
                >
                  Select all matching
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setSelectedMatterIds([])}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Clear all
                </button>
              </div>
            </div>

            {/* Matters list */}
            <div className="border border-border/80 rounded-xl overflow-hidden divide-y divide-border/60 max-h-72 overflow-y-auto">
              {matters.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No matters found in firm directory.
                </div>
              ) : (
                matters
                  .filter((m: any) => {
                    const clientName = m.client?.full_name || m.clients?.full_name || "";
                    const matchesSearch =
                      m.title.toLowerCase().includes(caseSearchQuery.toLowerCase()) ||
                      clientName.toLowerCase().includes(caseSearchQuery.toLowerCase()) ||
                      Boolean(m.filing_number && m.filing_number.toLowerCase().includes(caseSearchQuery.toLowerCase()));
                    const p = (m.practice_area || m.case_type || "").toLowerCase();
                    const matchesPractice =
                      casePracticeFilter === "all" ||
                      (casePracticeFilter === "immigration" && (p.includes("immigrat") || p.includes("green_card") || p.includes("asylum") || p.includes("citizenship") || p.includes("tps"))) ||
                      (casePracticeFilter === "injury" && (p.includes("injur") || p.includes("accident") || p.includes("malpractice"))) ||
                      (casePracticeFilter === "family" && (p.includes("family") || p.includes("divorce") || p.includes("custody")));
                    return matchesSearch && matchesPractice;
                  })
                  .map((matter: any) => {
                    const isChecked = selectedMatterIds.includes(matter.id);
                    const clientName = matter.client?.full_name || matter.clients?.full_name || "Client";
                    return (
                      <div
                        key={matter.id}
                        onClick={() => handleToggleMatterSelect(matter.id)}
                        className={cn(
                          "p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors text-xs select-none",
                          isChecked ? "bg-amber-500/10 dark:bg-amber-500/15" : "hover:bg-muted/40"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() => handleToggleMatterSelect(matter.id)}
                            className="size-4"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-foreground truncate">{matter.title}</p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {clientName}
                              {matter.filing_number ? ` · Filing #${matter.filing_number}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-border">
                            {matter.case_type || "Matter"}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {matter.stage || "OPEN"}
                          </span>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>

          <div className="p-4 border-t border-border/70 flex items-center justify-between bg-card/60">
            <span className="text-xs text-muted-foreground">
              Assigning {selectedMatterIds.length} case{selectedMatterIds.length === 1 ? "" : "s"} as {assignRole}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCaseAssignTarget(null)}
                className="h-9 text-xs"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={submitCaseAssignments}
                disabled={assignCasesMut.isPending}
                className="btn-gold font-bold h-9 text-xs px-4"
              >
                {assignCasesMut.isPending ? "Saving..." : "Save Case Assignments"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Set Credentials Dialog */}
      <Dialog open={!!credsTarget} onOpenChange={(open) => !open && setCredsTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Manage Portal Login</DialogTitle>
            <DialogDescription>
              Set temporary password and portal role for {credsTarget?.full_name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Temporary Password</Label>
              <div className="flex items-center gap-2">
                <Input
                  value={credsPassword}
                  onChange={(e) => setCredsPassword(e.target.value)}
                  className="font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCredsPassword(generatePassword())}
                >
                  <Sparkles className="size-3.5 mr-1" />
                  Gen
                </Button>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs cursor-pointer select-none text-muted-foreground hover:text-foreground">
              <Checkbox
                checked={credsNotifyEmail}
                onCheckedChange={(checked) => setCredsNotifyEmail(Boolean(checked))}
              />
              <span className="flex items-center gap-1.5 font-medium">
                <Mail className="size-3.5 text-amber-500" />
                Send credentials notification email via SMTP
              </span>
            </label>

            <Button
              className="w-full btn-gold font-bold"
              onClick={submitCredentials}
              disabled={setCredsMut.isPending || !credsPassword}
            >
              {setCredsMut.isPending ? "Saving..." : "Update Credentials & Notify"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Roles & Permissions Policy Matrix Modal */}
      <Dialog open={rolesMatrixOpen} onOpenChange={setRolesMatrixOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-extrabold text-foreground">
              <ShieldCheck className="h-5 w-5 text-amber-500" />
              Role Responsibilities &amp; Caseload Access Controls
            </DialogTitle>
            <DialogDescription>
              SuperAdmin maintains complete oversight firm-wide. Each staff role operates on an isolated dashboard scoped to their assigned caseload and token permissions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Roles Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  role: "SuperAdmin / Managing Attorney",
                  scope: "Firm-wide Oversight",
                  badge: "bg-amber-500/15 text-amber-500 border-amber-500/30",
                  desc: "Unrestricted firm-wide visibility across all matters, executive financials, team assignments, practice types, and audit logs.",
                },
                {
                  role: "Attorney",
                  scope: "Assigned Caseload",
                  badge: "bg-purple-500/15 text-purple-400 border-purple-500/30",
                  desc: "Personal dashboard scoped strictly to their assigned cases, filings, clients, and prospective consultations.",
                },
                {
                  role: "Paralegal",
                  scope: "Assigned Matters",
                  badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
                  desc: "Prepares legal forms, manages document checklists, tracks deadlines, and advances pipeline milestones.",
                },
                {
                  role: "Case Manager",
                  scope: "Assigned Caseload",
                  badge: "bg-sky-500/15 text-sky-400 border-sky-500/30",
                  desc: "Coordinates client onboarding, intake interviews, document collection, and status updates.",
                },
                {
                  role: "Intake Specialist",
                  scope: "Leads & Bookings",
                  badge: "bg-amber-500/15 text-amber-400 border-amber-500/30",
                  desc: "Reviews incoming leads, evaluates case criteria, books discovery consultations, and initiates matters.",
                },
                {
                  role: "Billing Specialist",
                  scope: "Financial Operations",
                  badge: "bg-purple-500/15 text-purple-400 border-purple-500/30",
                  desc: "Issues invoices, monitors trust retainers, tracks payment plans, and records collections.",
                },
              ].map((item, idx) => (
                <div key={idx} className="p-3.5 rounded-xl border border-border/80 bg-card/60 space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-xs text-foreground">{item.role}</span>
                    <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0", item.badge)}>
                      {item.scope}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-normal">{item.desc}</p>
                </div>
              ))}
            </div>

            {/* Granular Permissions Table */}
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="bg-muted/40 p-3 border-b border-border font-bold text-xs text-foreground">
                Configurable Permission Modules
              </div>
              <div className="divide-y divide-border/60 text-xs">
                {ALL_PERMISSIONS.map((p) => (
                  <div key={p.key} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-muted/10 transition-colors">
                    <div>
                      <p className="font-semibold text-foreground">{p.label}</p>
                      <p className="text-[11px] text-muted-foreground">{p.description}</p>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground shrink-0 self-start sm:self-center">
                      {p.category}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
