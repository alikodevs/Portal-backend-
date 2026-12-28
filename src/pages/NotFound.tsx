import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Home } from "lucide-react";

const NotFound = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const insidePortalLayout = pathname.startsWith("/app") || pathname.startsWith("/client");
  const isStaff = Boolean(user && user.role !== "CLIENT");
  const isClient = Boolean(user && user.role === "CLIENT");
  const targetPath = isStaff ? "/app" : isClient ? "/client" : "/";
  const targetLabel = isStaff ? "Back to Practice Portal" : isClient ? "Back to Client Portal" : "Return to Home";

  return (
    <div className={insidePortalLayout ? "flex min-h-[60vh] flex-col" : "flex min-h-screen flex-col bg-background"}>
      {user && !insidePortalLayout && (
        <header className="border-b bg-card px-6 py-3 flex items-center justify-between">
          <Link to={targetPath} className="font-bold text-sm text-foreground flex items-center gap-2">
            <Home className="h-4 w-4 text-amber-500" />
            Practice Portal
          </Link>
          <div className="flex items-center gap-3 text-xs">
            {isStaff && (
              <>
                <Link to="/app" className="text-muted-foreground hover:text-foreground">Dashboard</Link>
                <Link to="/app/matters" className="text-muted-foreground hover:text-foreground">Matters</Link>
                <Link to="/app/clients" className="text-muted-foreground hover:text-foreground">Clients</Link>
                <Link to="/app/settings" className="text-muted-foreground hover:text-foreground">Settings</Link>
              </>
            )}
            {isClient && (
              <>
                <Link to="/client" className="text-muted-foreground hover:text-foreground">Dashboard</Link>
                <Link to="/client/documents" className="text-muted-foreground hover:text-foreground">Documents</Link>
                <Link to="/client/messages" className="text-muted-foreground hover:text-foreground">Messages</Link>
              </>
            )}
          </div>
        </header>
      )}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="text-center space-y-4">
          <h1 className="text-5xl font-extrabold text-foreground">404</h1>
          <p className="text-lg text-muted-foreground">Oops! Page not found</p>
          <Link to={targetPath}>
            <Button variant="outline" className="gap-2 mt-2">
              <ArrowLeft className="h-4 w-4" />
              {targetLabel}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
