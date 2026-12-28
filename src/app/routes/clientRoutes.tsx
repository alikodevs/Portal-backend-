import { lazy } from "react";
import { Route } from "react-router-dom";
import { RequirePortal } from "@/features/auth/ui/RequirePortal";
import NotFound from "@/pages/NotFound";

const ClientLayout = lazy(() => import("@/components/layout/ClientLayout"));
const ClientDashboardContent = lazy(() => import("@/pages/client/ClientDashboardContent"));
const ClientIntakePage = lazy(() => import("@/pages/client/ClientIntakePage"));
const ClientDocumentsContent = lazy(() => import("@/pages/client/ClientDocumentsContent"));
const ClientAppointmentsContent = lazy(() => import("@/pages/client/ClientAppointmentsContent"));
const ClientMessagesContent = lazy(() => import("@/pages/client/ClientMessagesContent"));
const ClientPaymentsContent = lazy(() => import("@/pages/client/ClientPaymentsContent"));
const ClientStatusContent = lazy(() => import("@/pages/client/ClientStatusContent"));
const ClientSettingsPage = lazy(() => import("@/pages/client/ClientSettingsPage"));

export const clientRoutes = (
  <Route path="/client" element={<RequirePortal portal="client"><ClientLayout /></RequirePortal>}>
    <Route index element={<ClientDashboardContent />} />
    <Route path="intake" element={<ClientIntakePage />} />
    <Route path="documents" element={<ClientDocumentsContent />} />
    <Route path="appointments" element={<ClientAppointmentsContent />} />
    <Route path="messages" element={<ClientMessagesContent />} />
    <Route path="payments" element={<ClientPaymentsContent />} />
    <Route path="status" element={<ClientStatusContent />} />
    <Route path="settings" element={<ClientSettingsPage />} />
    <Route path="*" element={<NotFound />} />
  </Route>
);
