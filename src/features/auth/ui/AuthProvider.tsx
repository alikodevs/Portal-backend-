import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useAuthStore } from "../model/authStore";
import { getActivePortal, getPortalKeys, getPortalToken } from "@/lib/portalSession";
import { SESSION_CHANGED_EVENT, SESSION_EXPIRED_EVENT } from "@/lib/sessionCoordinator";

export function AuthProvider({ children }: { children: ReactNode }) {
  const initAuth = useAuthStore((s) => s.initAuth);
  const clearSession = useAuthStore((s) => s.clearSession);
  const location = useLocation();
  const portal = location.pathname.startsWith("/platform") ? "platform" : getActivePortal();
  const cancelPending = useAuthStore((s) => s.cancelPending);
  const [active, setActive] = useState<string>();

  useEffect(() => {
    setActive(portal);
    if (portal === "platform") return;
    void initAuth();

    const handleStorage = (event: StorageEvent) => {
      const keys = getPortalKeys(portal);
      if (event.key !== null && event.key !== keys.token && event.key !== keys.user) return;
      if (!getPortalToken(portal)) clearSession();
      else void initAuth();
    };
    const handleSession = (event: Event) => {
      if ((event as CustomEvent).detail?.portal !== portal) return;
      if (event.type === SESSION_EXPIRED_EVENT) clearSession();
      else void initAuth();
    };

    // Native storage events synchronize other tabs. Custom events cover this tab.
    window.addEventListener("storage", handleStorage);
    window.addEventListener(SESSION_CHANGED_EVENT, handleSession);
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSession);
    return () => {
      cancelPending();
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(SESSION_CHANGED_EVENT, handleSession);
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSession);
    };
  }, [portal, clearSession, initAuth, cancelPending]);

  return active === portal ? <>{children}</> : null;
}
