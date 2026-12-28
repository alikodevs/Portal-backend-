import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard, Building2, Users, LifeBuoy, Receipt, Tags, Target, Globe, UserCog, History, Settings, LogOut, Menu, X, ExternalLink, Search, Wallet,
} from "lucide-react";
import logoDark from "@/assets/brand/logo-dark.png";
import { DEMO, setPlatformToken } from "@/lib/platform/api";
import { usePageTitle } from "@/lib/platform/title";
import { api } from "@/lib/platform/api";
import { useCan, useMe } from "@/lib/platform/auth";
import type { Overview, Permission } from "@/lib/platform/types";
import { Avatar, cx } from "@/components/platform/ui";

const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://practiceportal.alikohub.com";

type Item = { to: string; label: string; icon: typeof Building2; perm: Permission; count?: (o: Overview) => number };
const GROUPS: { label: string; items: Item[] }[] = [
  { label: "", items: [{ to: "/platform", label: "Overview", icon: LayoutDashboard, perm: "firms:read" }] },
  { label: "Customers", items: [
    { to: "/platform/firms", label: "Firms", icon: Building2, perm: "firms:read" },
    { to: "/platform/users", label: "Firm users", icon: Users, perm: "users:read" },
    { to: "/platform/support", label: "Support", icon: LifeBuoy, perm: "support:read", count: (o) => o.support.open },
  ] },
  { label: "Revenue", items: [
    { to: "/platform/billing", label: "Billing", icon: Receipt, perm: "billing:read", count: (o) => o.overdue.count ?? o.overdue.invoices.length },
    { to: "/platform/plans", label: "Plans and pricing", icon: Tags, perm: "billing:read" },
  ] },
  { label: "Growth", items: [
    { to: "/platform/leads", label: "Leads", icon: Target, perm: "leads:read", count: (o) => o.leads.byStage.find((s) => s.stage === "NEW")?.n ?? 0 },
    { to: "/platform/sales", label: "Sales", icon: Wallet, perm: "view_own_affiliates" },
    { to: "/platform/website", label: "Website", icon: Globe, perm: "content:read" },
  ] },
  { label: "Admin", items: [
    { to: "/platform/team", label: "Team", icon: UserCog, perm: "team:manage" },
    { to: "/platform/audit", label: "Audit log", icon: History, perm: "audit:read" },
    { to: "/platform/settings", label: "Settings", icon: Settings, perm: "billing:read" },
  ] },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const can = useCan();
  const me = useMe();
  const qc = useQueryClient();
  const nav = useNavigate();
  const ov = useQuery({ queryKey: ["overview"], queryFn: () => api<Overview>("/metrics/overview"), enabled: can("firms:read"), staleTime: 60_000 });
  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    setPlatformToken(null);
    qc.clear();
    nav("/platform/login");
  }
  return (
    <div className="flex h-full flex-col bg-navy text-white">
      <Link to="/platform" onClick={onNavigate} className="block px-5 pb-5 pt-6" aria-label="Practice Portal admin home">
        <img src={logoDark} alt="Practice Portal" width={188} height={44} className="h-11 w-auto" />
        <span className="mt-2 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-mist">Admin</span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Main">
        {GROUPS.map((g) => {
          const items = g.items.filter((i) => can(i.perm));
          if (!items.length) return null;
          return (
            <div key={g.label || "top"} className="mb-4">
              {g.label && <p className="mb-1.5 px-3 text-[11.5px] font-semibold text-mist/70">{g.label}</p>}
              {items.map(({ to, label, icon: I, count }) => {
                const n = count && ov.data ? count(ov.data) : 0;
                return (
                  <NavLink key={to} to={to} end={to === "/platform"} onClick={onNavigate}
                    className={({ isActive }) => cx("mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] font-semibold transition",
                      isActive ? "bg-white text-navy" : "text-white/80 hover:bg-white/8 hover:text-white")}>
                    {({ isActive }) => (<>
                      <I size={18} className={isActive ? "text-flame" : ""} aria-hidden />
                      <span className="flex-1">{label}</span>
                      {n > 0 && <span className={cx("rounded-full px-2 text-[11px] font-bold", isActive ? "bg-peach text-flame" : "bg-flame text-white")}>{n}</span>}
                    </>)}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <Avatar name={me.name} size={34} tone="orange" />
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{me.name}</p><p className="truncate text-[12px] text-mist">{me.roleLabel}</p></div>
          <button onClick={signOut} className="rounded-lg p-2 text-mist hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
        </div>
      </div>
    </div>
  );
}

export function Shell() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  usePageTitle("Practice Portal Admin");
  return (
    <div className="min-h-screen bg-cream text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[256px] lg:block"><Sidebar /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[272px] shadow-pop">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 z-10 rounded-lg p-2 text-white" aria-label="Close menu"><X size={20} /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
      <div className="lg:pl-[256px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur md:px-8">
          <button className="rounded-lg p-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <form className="relative max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/platform/firms?q=${encodeURIComponent(q.trim())}`); }} role="search">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a firm, owner or email" aria-label="Find a firm"
              className="h-10 w-full rounded-xl border border-line bg-cream pl-9 pr-3 text-sm outline-none focus:border-navy focus:bg-white focus:ring-4 focus:ring-navy/10" />
          </form>
          {DEMO && <span className="ml-auto hidden rounded-full bg-flame/10 px-3 py-1.5 text-[12.5px] font-semibold text-flame md:inline">Preview with sample data · changes aren't saved</span>}
          <a href={SITE_URL} target="_blank" rel="noreferrer" className={`${DEMO ? "" : "ml-auto "}hidden items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-sub hover:bg-cream hover:text-ink sm:flex`}>
            View website<ExternalLink size={14} aria-hidden />
          </a>
        </header>
        <main className="mx-auto max-w-[1360px] px-4 py-7 md:px-8"><PageBoundary key={loc.pathname}><Outlet /></PageBoundary></main>
      </div>
    </div>
  );
}

export function NoAccess({ children }: { children?: ReactNode }) {
  return <div className="py-20 text-center text-sub">{children ?? "Your role doesn't include this page. Ask an owner or admin for access."}</div>;
}

/** Keeps one broken page from blanking the whole dashboard. */
class PageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        <p className="font-bold">This page hit a problem.</p>
        <p className="mt-1">Reload to try again. If it keeps happening, tell your developer: {this.state.error.message}</p>
        <button className="mt-3 rounded-xl bg-navy px-4 py-2 font-semibold text-white" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
