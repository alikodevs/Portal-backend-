import { lazy, Suspense } from "react";
import { Navigate, Route } from "react-router-dom";
import { RequireAuth as RequirePlatformAuth, useCan as usePlatformCan, useMe } from "@/lib/platform/auth";
import { Shell as PlatformShell, NoAccess as PlatformNoAccess } from "@/components/layout/PlatformShell";
import { Skeleton as PlatformSkeleton, ToastProvider as PlatformToastProvider } from "@/components/platform/ui";
import type { Permission as PlatformPermission } from "@/lib/platform/types";

const PlatformLogin = lazy(() => import("@/pages/platform/Login"));
const PlatformAcceptInvite = lazy(() => import("@/pages/platform/AcceptInvite"));
const PlatformSalesRegister = lazy(() => import("@/pages/platform/SalesRegister"));
const PlatformOverview = lazy(() => import("@/pages/platform/Overview"));
const PlatformFirms = lazy(() => import("@/pages/platform/Firms"));
const PlatformFirmDetail = lazy(() => import("@/pages/platform/FirmDetail"));
const PlatformUsers = lazy(() => import("@/pages/platform/Users"));
const PlatformBilling = lazy(() => import("@/pages/platform/Billing"));
const PlatformPlans = lazy(() => import("@/pages/platform/Plans"));
const PlatformLeads = lazy(() => import("@/pages/platform/Leads"));
const PlatformLeadDetail = lazy(() => import("@/pages/platform/LeadDetail"));
const PlatformSupport = lazy(() => import("@/pages/platform/Support"));
const PlatformTicketDetail = lazy(() => import("@/pages/platform/TicketDetail"));
const PlatformWebsite = lazy(() => import("@/pages/platform/Website"));
const PlatformTeam = lazy(() => import("@/pages/platform/Team"));
const PlatformAudit = lazy(() => import("@/pages/platform/Audit"));
const PlatformSettings = lazy(() => import("@/pages/platform/Settings"));
const PlatformSalesDashboard = lazy(() => import("@/pages/platform/SalesDashboard"));

function PlatformGate({ perm, children }: { perm: PlatformPermission; children: React.ReactNode }) {
  const can = usePlatformCan();
  return can(perm) ? <Suspense fallback={<PlatformSkeleton className="h-64" />}>{children}</Suspense> : <PlatformNoAccess />;
}

function PlatformHome() {
  const me = useMe();
  const can = usePlatformCan();
  if (me.role === "SALES" || (!can("firms:read") && can("view_own_affiliates"))) {
    return <PlatformGate perm="view_own_affiliates"><PlatformSalesDashboard /></PlatformGate>;
  }
  if (!can("firms:read")) {
    if (can("support:read")) return <Navigate to="/platform/support" replace />;
    if (can("content:read")) return <Navigate to="/platform/website" replace />;
    if (can("billing:read")) return <Navigate to="/platform/billing" replace />;
  }
  return <PlatformGate perm="firms:read"><PlatformOverview /></PlatformGate>;
}

const PlatformFallback = () => <div className="pp-admin min-h-screen grid place-items-center" aria-busy="true" aria-label="Loading">Loading…</div>;
const withPlatformFallback = (el: React.ReactNode) => <Suspense fallback={<PlatformFallback />}>{el}</Suspense>;

export const platformRoutes = (
  <>
    <Route path="/platform/login" element={withPlatformFallback(<PlatformToastProvider><PlatformLogin /></PlatformToastProvider>)} />
    <Route path="/platform/accept-invite" element={withPlatformFallback(<PlatformToastProvider><PlatformAcceptInvite /></PlatformToastProvider>)} />
    <Route path="/platform/sales/register" element={withPlatformFallback(<PlatformToastProvider><PlatformSalesRegister /></PlatformToastProvider>)} />
    <Route path="/platform" element={<PlatformToastProvider><RequirePlatformAuth><div className="pp-admin"><PlatformShell /></div></RequirePlatformAuth></PlatformToastProvider>}>
      <Route index element={<PlatformHome />} />
      <Route path="sales" element={<PlatformGate perm="view_own_affiliates"><PlatformSalesDashboard /></PlatformGate>} />
      <Route path="firms" element={<PlatformGate perm="firms:read"><PlatformFirms /></PlatformGate>} />
      <Route path="firms/:id" element={<PlatformGate perm="firms:read"><PlatformFirmDetail /></PlatformGate>} />
      <Route path="users" element={<PlatformGate perm="users:read"><PlatformUsers /></PlatformGate>} />
      <Route path="billing" element={<PlatformGate perm="billing:read"><PlatformBilling /></PlatformGate>} />
      <Route path="plans" element={<PlatformGate perm="billing:read"><PlatformPlans /></PlatformGate>} />
      <Route path="leads" element={<PlatformGate perm="leads:read"><PlatformLeads /></PlatformGate>} />
      <Route path="leads/:id" element={<PlatformGate perm="leads:read"><PlatformLeadDetail /></PlatformGate>} />
      <Route path="support" element={<PlatformGate perm="support:read"><PlatformSupport /></PlatformGate>} />
      <Route path="support/:id" element={<PlatformGate perm="support:read"><PlatformTicketDetail /></PlatformGate>} />
      <Route path="website" element={<PlatformGate perm="content:read"><PlatformWebsite /></PlatformGate>} />
      <Route path="team" element={<PlatformGate perm="team:manage"><PlatformTeam /></PlatformGate>} />
      <Route path="audit" element={<PlatformGate perm="audit:read"><PlatformAudit /></PlatformGate>} />
      <Route path="settings" element={<Suspense fallback={<PlatformSkeleton className="h-64" />}><PlatformSettings /></Suspense>} />
      <Route path="*" element={<div className="py-24 text-center"><p className="text-5xl font-extrabold">404</p><p className="mt-2 text-sub">This page doesn't exist.</p></div>} />
    </Route>
  </>
);
