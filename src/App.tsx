import { Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ScopedQueries } from "@/app/providers/SessionQueries";
import { BrowserRouter, Routes } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { TenantProvider } from "@/contexts/TenantContext";
import { SiteProvider } from "@/lib/marketing/site";
import ScrollToTop from "@/components/ScrollToTop";
import { publicRoutes } from "@/app/routes/publicRoutes";
import { platformRoutes } from "@/app/routes/platformRoutes";
import { staffRoutes } from "@/app/routes/staffRoutes";
import { clientRoutes } from "@/app/routes/clientRoutes";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ScopedQueries>
          <TenantProvider>
            <SiteProvider>
              <TooltipProvider>
                <Toaster />
                <Sonner />
                <ScrollToTop />
                <Suspense fallback={<p className="p-8" role="status">Loading…</p>}>
                  <Routes>
                    {publicRoutes}
                    {clientRoutes}
                    {staffRoutes}
                    {platformRoutes}
                  </Routes>
                </Suspense>
              </TooltipProvider>
            </SiteProvider>
          </TenantProvider>
        </ScopedQueries>
      </AuthProvider>
    </BrowserRouter>
  );
}
