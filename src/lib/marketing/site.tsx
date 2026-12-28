import { useLocation } from "react-router-dom";
import { captureReferral } from "./referral";
/**
 * Loads the published website content from the platform API and shares it with
 * every page. The page renders at once from the last copy this browser saw (or the
 * built-in launch copy), then updates when fresh content arrives.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  Plane, HeartPulse, Users, Gavel, Briefcase, Home, ScrollText, IdCard, Scale, Landmark, Baby, Building2, Shield, KeyRound, History, Lock,
  Download, UserX, ShieldCheck, MessageCircle, Database, CreditCard, FileText, CalendarCheck, type LucideIcon,
} from "lucide-react";
import { DEFAULT_SITE, type Practice, type SiteContent } from "@/lib/marketing/content";
import { API_URL, PREVIEW } from "./api";

export const PLATFORM_API = ((import.meta.env.VITE_PLATFORM_API_URL as string | undefined) ?? `${API_URL}/platform`).replace(/\/$/, "");
const CACHE_KEY = "pp_site_v1";

const ICONS: Record<string, LucideIcon> = {
  plane: Plane, "heart-pulse": HeartPulse, users: Users, gavel: Gavel, briefcase: Briefcase, home: Home, "scroll-text": ScrollText,
  "id-card": IdCard, scale: Scale, landmark: Landmark, baby: Baby, "building-2": Building2, shield: Shield, "key-round": KeyRound,
  history: History, lock: Lock, download: Download, "user-x": UserX, "shield-check": ShieldCheck, "message-circle": MessageCircle,
  database: Database, "credit-card": CreditCard, "file-text": FileText, "calendar-check": CalendarCheck,
};
export const iconFor = (name: string): LucideIcon => ICONS[name] ?? Scale;

/** Fills any section missing from the API response with the launch copy, so a partial response can't break a page. */
function merge(api: Partial<SiteContent> | null): SiteContent {
  if (!api) return DEFAULT_SITE;
  const out = { ...DEFAULT_SITE } as Record<string, unknown>;
  for (const [k, v] of Object.entries(api)) if (v !== null && v !== undefined) out[k] = v;
  const s = out as SiteContent;
  if (!Array.isArray(s.practiceAreas) || !s.practiceAreas.length) s.practiceAreas = DEFAULT_SITE.practiceAreas;
  if (!Array.isArray(s.plans) || !s.plans.length) s.plans = DEFAULT_SITE.plans;
  return s;
}

function cached(): SiteContent | null {
  try { const raw = sessionStorage.getItem(CACHE_KEY); return raw ? merge(JSON.parse(raw)) : null; } catch { return null; }
}

const Ctx = createContext<SiteContent>(DEFAULT_SITE);

export function SiteProvider({ children }: { children: ReactNode }) {
  const { search, pathname } = useLocation();
  useEffect(() => {
    if (!PREVIEW && ["/signup", "/sign-up", "/demo", "/"].includes(pathname)) captureReferral(search);
  }, [search, pathname]);
  const [site, setSite] = useState<SiteContent>(() => (PREVIEW ? DEFAULT_SITE : cached() ?? DEFAULT_SITE));
  useEffect(() => {
    if (PREVIEW) return;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    fetch(`${PLATFORM_API}/public/site`, { signal: ctl.signal, headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Partial<SiteContent> | null) => {
        if (!data) return;
        setSite(merge(data));
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ }
      })
      .catch(() => { /* keep the cached or built-in copy */ })
      .finally(() => clearTimeout(t));
    return () => { clearTimeout(t); ctl.abort(); };
  }, []);
  return <Ctx.Provider value={site}>{children}</Ctx.Provider>;
}

export const useSite = () => useContext(Ctx);
export const usePractices = () => useSite().practiceAreas;
export const findPractice = (list: Practice[], slug?: string) => list.find((p) => p.slug === slug);

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen"];
/** 8 → "eight", so copy like "All eight practice areas" stays true when practices are added or hidden. */
export const countWord = (n: number) => WORDS[n] ?? String(n);
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
