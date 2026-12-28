import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import PublicHeader from "./PublicHeader";
import PublicFooter from "./PublicFooter";
import ScrollProgress from "@/components/public/ScrollProgress";
import StickyCTA from "@/components/public/StickyCTA";

const PublicLayout = () => {
  useEffect(() => {
    // Ensure public pages always render in clean light public theme
    document.body.classList.remove("otn-admin");
    document.body.classList.remove("dark");
    document.documentElement.classList.remove("dark");
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <ScrollProgress />
      <PublicHeader />
      <main className="flex-1">
        <Outlet />
      </main>
      <PublicFooter />
      <StickyCTA />
    </div>
  );
};

export default PublicLayout;
