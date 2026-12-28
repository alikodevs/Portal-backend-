import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { api, setPlatformToken } from "./api";
import type { Me, Permission, Role } from "./types";

const Ctx = createContext<Me | null>(null);

const adminPermissions: Permission[] = [
  "firms:read", "firms:write", "users:read", "users:write", "billing:read", "billing:write", "plans:write",
  "leads:read", "leads:write", "content:read", "content:write", "content:publish", "support:read", "support:write",
  "audit:read", "view_own_affiliates", "view_platform_plans", "manage_affiliates",
];
const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  OWNER: [...adminPermissions, "team:manage", "settings:write"],
  PLATFORM_ADMIN: [...adminPermissions, "team:manage", "settings:write"],
  ADMIN: adminPermissions,
  SALES: ["view_own_affiliates", "manage_own_referrals", "view_own_commissions", "view_platform_plans"],
  SUPPORT: ["support:read", "support:write", "users:read"],
  FINANCE: ["billing:read", "billing:write", "plans:write", "view_platform_plans"],
  CONTENT: ["content:read", "content:write", "content:publish"],
};

function normalizeMe(raw: unknown): Me | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const candidate = (value.admin ?? value.data ?? value) as Record<string, unknown>;
  const role = String(candidate.role || "").toUpperCase() as Role;
  if (!candidate.id || !Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role)) return null;
  return {
    ...(candidate as unknown as Me),
    id: String(candidate.id || ""),
    email: String(candidate.email || ""),
    name: String(candidate.name || candidate.full_name || candidate.email || "Platform user"),
    role,
    roleLabel: String(candidate.roleLabel || role.replace(/_/g, " ")),
    permissions: Array.isArray(candidate.permissions) && candidate.permissions.length
      ? candidate.permissions as Permission[]
      : ROLE_PERMISSIONS[role] || [],
  };
}

export function useMe() {
  const me = useContext(Ctx);
  if (!me) throw new Error("useMe outside RequireAuth");
  return me;
}

export function useCan() {
  const me = useMe();
  return (p: Permission) => me.permissions?.includes(p) ?? false;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const loc = useLocation();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["me"], queryFn: async () => normalizeMe(await api<unknown>("/auth/me")), retry: false, staleTime: 5 * 60_000 });
  useEffect(() => {
    const out = () => {
      setPlatformToken(null);
      qc.clear();
      navigate(`/platform/login?next=${encodeURIComponent(loc.pathname + loc.search)}`, { replace: true });
    };
    const need2fa = () => qc.invalidateQueries({ queryKey: ["me"] });
    window.addEventListener("pp:signed-out", out);
    window.addEventListener("pp:2fa-required", need2fa);
    return () => {
      window.removeEventListener("pp:signed-out", out);
      window.removeEventListener("pp:2fa-required", need2fa);
    };
  }, [loc.pathname, loc.search, navigate, qc]);
  if (q.isPending) return <div className="grid min-h-screen place-items-center bg-cream text-sub" aria-busy="true">Loading…</div>;
  if (!q.data) return <Navigate to={`/platform/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (q.data.mustEnable2fa && !loc.pathname.endsWith("/settings")) return <Navigate to="/platform/settings?setup2fa=1" replace />;
  return <Ctx.Provider value={q.data}>{children}</Ctx.Provider>;
}
