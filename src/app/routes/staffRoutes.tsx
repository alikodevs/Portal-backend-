import { lazy } from "react";
import { Navigate, Route } from "react-router-dom";
import { RequirePortal } from "@/features/auth/ui/RequirePortal";
import NotFound from "@/pages/NotFound";
import { useAuth } from "@/hooks/useAuth";
import { hasPermission, type PermissionKey } from "@/lib/permissions";

const StaffLayout = lazy(() => import("@/components/layout/StaffLayout"));
const DashboardHome = lazy(() => import("@/pages/app/DashboardHome"));
const LeadsPage = lazy(() => import("@/pages/app/LeadsPage"));
const ClientsPage = lazy(() => import("@/pages/app/ClientsPage"));
const MattersPage = lazy(() => import("@/pages/app/MattersPage"));
const MatterDetailPage = lazy(() => import("@/pages/app/MatterDetailPage"));
const TasksPage = lazy(() => import("@/pages/app/TasksPage"));
const AppointmentsPage = lazy(() => import("@/pages/app/AppointmentsPage"));
const DocumentsPage = lazy(() => import("@/pages/app/DocumentsPage"));
const BillingPage = lazy(() => import("@/pages/app/BillingPage"));
const USCISFormsPage = lazy(() => import("@/pages/app/USCISFormsPage"));
const SettingsPage = lazy(() => import("@/pages/app/SettingsPage"));
const MessagesPage = lazy(() => import("@/pages/app/MessagesPage"));
const EmployeesPage = lazy(() => import("@/pages/app/EmployeesPage"));
const AuditLogsPage = lazy(() => import("@/pages/app/AuditLogsPage"));
const PracticeDashboard = lazy(() => import("@/components/staff/PracticeDashboard"));
const PracticeConfigurationPage = lazy(() => import("@/pages/app/PracticeConfigurationPage"));

function RequirePermission({ permission, children }: { permission: PermissionKey | PermissionKey[]; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  const required = Array.isArray(permission) ? permission : [permission];
  if (!required.some((p) => hasPermission(user, p))) {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}

export const staffRoutes = (
  <Route path="/app" element={<RequirePortal portal="firm"><StaffLayout /></RequirePortal>}>
    <Route index element={<DashboardHome />} />
    <Route path="leads" element={<RequirePermission permission="view_leads"><LeadsPage /></RequirePermission>} />
    <Route path="clients" element={<RequirePermission permission="view_all_clients"><ClientsPage /></RequirePermission>} />
    <Route path="matters" element={<RequirePermission permission={["view_all_matters", "manage_matters"]}><MattersPage /></RequirePermission>} />
    <Route path="matters/:id" element={<RequirePermission permission={["view_all_matters", "manage_matters"]}><MatterDetailPage /></RequirePermission>} />
    <Route path="tasks" element={<RequirePermission permission="manage_tasks"><TasksPage /></RequirePermission>} />
    <Route path="appointments" element={<RequirePermission permission="manage_appointments"><AppointmentsPage /></RequirePermission>} />
    <Route path="calendar" element={<RequirePermission permission="manage_appointments"><AppointmentsPage /></RequirePermission>} />
    <Route path="documents" element={<RequirePermission permission="manage_documents"><DocumentsPage /></RequirePermission>} />
    <Route path="messages" element={<RequirePermission permission="send_messages"><MessagesPage /></RequirePermission>} />
    <Route path="billing" element={<RequirePermission permission="manage_billing"><BillingPage /></RequirePermission>} />
    <Route path="uscis-forms" element={<RequirePermission permission={["view_all_matters", "manage_matters"]}><USCISFormsPage /></RequirePermission>} />
    <Route path="employees" element={<RequirePermission permission="manage_team"><EmployeesPage /></RequirePermission>} />
    <Route path="injury" element={<Navigate to="/app/matters?practice=personal_injury" replace />} />
    <Route path="injury/:category" element={<Navigate to="/app/matters?practice=personal_injury" replace />} />
    <Route path="audit" element={<RequirePermission permission="view_audit_logs"><AuditLogsPage /></RequirePermission>} />
    <Route path="audit-logs" element={<Navigate to="/app/audit" replace />} />
    <Route path="practice/:area" element={<RequirePermission permission={["view_all_matters", "manage_matters"]}><PracticeDashboard /></RequirePermission>} />
    <Route path="settings" element={<RequirePermission permission="manage_settings"><SettingsPage /></RequirePermission>} />
    <Route path="settings/practice" element={<RequirePermission permission="manage_practice_settings"><PracticeConfigurationPage /></RequirePermission>} />
    <Route path="*" element={<NotFound />} />
  </Route>
);
