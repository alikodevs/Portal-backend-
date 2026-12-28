import { useState } from "react";
import { Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  useEmployees,
  useCaseAssignments,
  useCreateAssignment,
  useDeleteAssignment,
  AssignmentRole,
  assignmentRoleLabels,
  employeeRoleLabels,
} from "@/hooks/useEmployees";

interface Props {
  matterId: string;
}

export default function AssignmentManager({ matterId }: Props) {
  const { data: employees, isLoading: loadingEmp } = useEmployees();
  const { data: assignments, isLoading: loadingAssign } = useCaseAssignments(matterId);
  const createMut = useCreateAssignment();
  const deleteMut = useDeleteAssignment();

  const [employeeId, setEmployeeId] = useState("");
  const [role, setRole] = useState<AssignmentRole>("ATTORNEY");

  const activeEmployees = (employees ?? []).filter((e) => e.status === "active");

  const handleAdd = async () => {
    if (!employeeId) return;
    await createMut.mutateAsync({ matter_id: matterId, employee_id: employeeId, assignment_role: role });
    setEmployeeId("");
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Currently assigned</Label>
        {loadingAssign ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : !assignments?.length ? (
          <div className="text-sm text-muted-foreground italic">No one assigned yet.</div>
        ) : (
          <div className="space-y-2">
            {assignments.map((a) => {
              const emp = a.employee || a.employees;
              return (
                <div key={a.id} className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
                  <div>
                    <div className="font-medium text-sm">{emp?.full_name || "Staff Member"}</div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <Badge variant="outline" className="text-xs">{assignmentRoleLabels[a.assignment_role] || a.assignment_role}</Badge>
                      {emp?.role && (
                        <span className="text-xs text-muted-foreground">{employeeRoleLabels[emp.role] || emp.role}</span>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteMut.mutate(a.id)}
                    disabled={deleteMut.isPending}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="space-y-3 pt-4 border-t">
        <Label className="text-xs uppercase tracking-wider text-muted-foreground">Add employee to case</Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Employee</Label>
            <Select value={employeeId} onValueChange={setEmployeeId} disabled={loadingEmp}>
              <SelectTrigger><SelectValue placeholder="Select employee..." /></SelectTrigger>
              <SelectContent>
                {activeEmployees.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    No active employees. Add one in Employees.
                  </div>
                ) : (
                  activeEmployees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name} — {employeeRoleLabels[e.role]}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Assignment role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as AssignmentRole)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(assignmentRoleLabels).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button onClick={handleAdd} disabled={!employeeId || createMut.isPending} className="w-full">
          <UserPlus className="h-4 w-4 mr-2" />
          Assign to case
        </Button>
      </div>
    </div>
  );
}
