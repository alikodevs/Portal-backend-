import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { employeeService, httpClient, DEFAULT_TENANT_ID } from "@/services";
import { getPortalTenantId } from "@/lib/portalSession";

export type EmployeeRole = string;

export type AssignmentRole =
  | "ATTORNEY"
  | "PARALEGAL"
  | "CASE_MANAGER"
  | "INTAKE_SPECIALIST"
  | "BILLING_STAFF";

export interface Employee {
  id: string;
  tenant_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: EmployeeRole;
  department: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  has_credentials?: boolean;
  portal_role?: string;
  user_id?: string | null;
  permissions?: string[];
  assignments_count?: number;
  assignments?: any[];
}

export interface CaseAssignment {
  id: string;
  tenant_id: string;
  matter_id: string;
  employee_id: string;
  assignment_role: AssignmentRole;
  assigned_by: string | null;
  assigned_at: string;
  status: string;
  employees?: Employee;
  employee?: Employee;
}

export const employeeRoleLabels: Record<EmployeeRole, string> = {
  ATTORNEY: "Attorney",
  PARALEGAL: "Paralegal",
  INTAKE_SPECIALIST: "Intake Specialist",
  CASE_MANAGER: "Case Manager",
  BILLING_STAFF: "Billing Staff",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super Admin",
};

export const assignmentRoleLabels: Record<AssignmentRole, string> = {
  ATTORNEY: "Attorney",
  PARALEGAL: "Paralegal",
  CASE_MANAGER: "Case Manager",
  INTAKE_SPECIALIST: "Intake Specialist",
  BILLING_STAFF: "Billing Staff",
};

// ============ EMPLOYEES ============
export function useEmployees() {
  return useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const data = await employeeService.getEmployees();
      return (data ?? []) as unknown as Employee[];
    },
  });
}

export function useCreateEmployee() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (
      employee: Omit<Employee, "id" | "tenant_id" | "created_at" | "updated_at" | "status"> & { status?: string }
    ) => {
      const activeTenantId = getPortalTenantId() || DEFAULT_TENANT_ID;
      return await employeeService.createEmployee({
        ...employee,
        tenant_id: (employee as any).tenant_id || activeTenantId,
      } as any);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "Employee added successfully" });
    },
    onError: (e: Error) => toast({ title: "Failed to add employee", description: e.message, variant: "destructive" }),
  });
}

export function useUpdateEmployee() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Employee> & { id: string }) => {
      return await employeeService.updateEmployee(id, updates as any);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "Employee updated successfully" });
    },
    onError: (e: Error) => toast({ title: "Failed to update employee", description: e.message, variant: "destructive" }),
  });
}

export function useDeleteEmployee() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      await httpClient.delete(`/employees/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({ title: "Employee removed successfully" });
    },
    onError: (e: Error) => toast({ title: "Failed to remove employee", description: e.message, variant: "destructive" }),
  });
}

export function useSetEmployeeCredentials() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      id,
      password,
      role,
      notify_email = true,
      permissions,
    }: {
      id: string;
      password: string;
      role?: string;
      notify_email?: boolean;
      permissions?: string[];
    }) => {
      return await employeeService.setCredentials(id, {
        password,
        role,
        notify_email,
        permissions,
      });
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({
        title: "Credentials Saved",
        description: res?.message || "Staff login credentials have been saved and email notification sent.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Failed to set credentials", description: e.message, variant: "destructive" }),
  });
}

export function useSendEmployeeCredentials() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, password, role }: { id: string; password?: string; role?: string }) => {
      return await employeeService.sendCredentials(id, { password, role });
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      toast({
        title: "Credentials Emailed",
        description: res?.message || "Staff member has been notified with login credentials via SMTP.",
      });
    },
    onError: (e: Error) =>
      toast({
        title: "Failed to send credentials",
        description: e.message,
        variant: "destructive",
      }),
  });
}

export function useEmployeeCases(employeeId?: string) {
  return useQuery({
    queryKey: ["employee-cases", employeeId],
    enabled: !!employeeId,
    queryFn: async () => {
      const res = await httpClient.get<{ data: CaseAssignment[] } | CaseAssignment[]>(`/employees/${employeeId}/cases`);
      if (Array.isArray(res)) return res;
      return (res as any)?.data || [];
    },
  });
}

export function useAssignCasesToEmployee() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      id,
      matter_ids,
      assignment_role,
    }: {
      id: string;
      matter_ids: string[];
      assignment_role?: string;
    }) => {
      return await httpClient.post<{ success: boolean; message: string; count: number; data: any[] }>(
        `/employees/${id}/cases`,
        {
          matter_ids,
          assignment_role,
        }
      );
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: ["matters"] });
      qc.invalidateQueries({ queryKey: ["case-assignments-all"] });
      qc.invalidateQueries({ queryKey: ["employee-cases"] });
      toast({
        title: "Case Assignments Updated",
        description: res?.message || "Cases successfully assigned to staff member.",
      });
    },
    onError: (e: Error) =>
      toast({ title: "Failed to update assignments", description: e.message, variant: "destructive" }),
  });
}

// ============ CASE ASSIGNMENTS ============
export function useCaseAssignments(matterId?: string) {
  return useQuery({
    queryKey: ["case-assignments", matterId],
    enabled: !!matterId,
    queryFn: async () => {
      const matter = await httpClient.get<any>(`/matters/${matterId}`);
      return (matter?.assignments ?? []) as unknown as CaseAssignment[];
    },
  });
}

export function useAllAssignments() {
  return useQuery({
    queryKey: ["case-assignments-all"],
    queryFn: async () => {
      const matters = await httpClient.get<any[]>('/matters');
      const allAssignments: CaseAssignment[] = [];
      matters?.forEach((m: any) => {
        if (Array.isArray(m.assignments)) {
          allAssignments.push(...m.assignments);
        }
      });
      return allAssignments;
    },
  });
}

export function useCreateAssignment() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (a: { matter_id: string; employee_id: string; assignment_role: AssignmentRole }) => {
      const activeTenantId = getPortalTenantId() || DEFAULT_TENANT_ID;
      return await httpClient.post('/matters/assignments', {
        ...a,
        tenant_id: activeTenantId,
      });
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["case-assignments", vars.matter_id] });
      qc.invalidateQueries({ queryKey: ["case-assignments-all"] });
      toast({ title: "Employee assigned to case" });
    },
    onError: (e: Error) => toast({ title: "Failed to assign", description: e.message, variant: "destructive" }),
  });
}

export function useDeleteAssignment() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      await httpClient.delete(`/matters/assignments/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["case-assignments"] });
      qc.invalidateQueries({ queryKey: ["case-assignments-all"] });
      toast({ title: "Assignment removed" });
    },
    onError: (e: Error) => toast({ title: "Failed to remove", description: e.message, variant: "destructive" }),
  });
}
