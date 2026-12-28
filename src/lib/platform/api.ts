/** Admin API client: cookie session, CSRF header, typed errors. */
export const API_BASE = (
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.VITE_API_BASE_URL as string | undefined)
)?.replace(/\/$/, "") ?? "/api";
const PLATFORM_BASE = `${API_BASE}/platform`;
const PLATFORM_TOKEN_KEY = "pp_platform_access_token";

let platformToken: string | null = typeof window !== "undefined" ? window.sessionStorage.getItem(PLATFORM_TOKEN_KEY) : null;

export function setPlatformToken(token: string | null) {
  platformToken = token;
  if (typeof window === "undefined") return;
  if (token) window.sessionStorage.setItem(PLATFORM_TOKEN_KEY, token);
  else window.sessionStorage.removeItem(PLATFORM_TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
  /** Field errors as { field: "message" } when the API returned them. */
  get fields(): Record<string, string> {
    const d = this.details;
    if (d && typeof d === "object" && !Array.isArray(d)) {
      return Object.fromEntries(Object.entries(d as Record<string, string[]>).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]));
    }
    if (Array.isArray(d)) return Object.fromEntries((d as { path: string; message: string }[]).map((x) => [x.path, x.message]));
    return {};
  }
}

export type PlatformAudience = "admin" | "sales" | "public";
export type ApiOptions = { method?: string; body?: unknown; query?: Record<string, unknown>; audience?: PlatformAudience; signal?: AbortSignal };

export const DEMO = import.meta.env.VITE_DEMO === "1";

function platformErrorMessage(status: number, data: { message?: unknown; error?: unknown } | null) {
  if (status >= 500) return "The platform service is temporarily unavailable. Please try again.";
  const messages = Array.isArray(data?.message) ? data.message : [data?.message];
  const message = messages.filter((item): item is string => typeof item === "string" && !!item.trim()).join(" ");
  if (status === 404 && /^Cannot (GET|POST|PUT|PATCH|DELETE) \//.test(message)) {
    return "This feature is unavailable on the connected platform server.";
  }
  return message || (typeof data?.error === "string" && data.error.trim()) || `Platform request failed (HTTP ${status}).`;
}

export async function api<T = unknown>(path: string, { method = "GET", body, query, audience = "admin", signal }: ApiOptions = {}): Promise<T> {
  if (DEMO) return (await import("@/demo/platformDemoApi")).demoApi<T>(path, { method, body, query });
  let url = audience === "public" ? `${PLATFORM_BASE}${path}` : `${PLATFORM_BASE}/${audience}${path}`;
  if (query) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
    const s = p.toString();
    if (s) url += `?${s}`;
  }
  const isPublic = audience === "public";
  let res: Response;
  try {
    res = await fetch(url, {
      method, signal, credentials: isPublic ? "omit" : "include",
      headers: {
        ...(isPublic ? {} : { "X-PP-Admin": "1", ...(platformToken ? { Authorization: `Bearer ${platformToken}` } : {}) }),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event("pp:signed-out"));
    if (res.status === 403 && data?.details?.code === "TWO_FACTOR_REQUIRED") window.dispatchEvent(new Event("pp:2fa-required"));
    throw new ApiError(res.status, platformErrorMessage(res.status, data), data?.details);
  }
  if (audience === "admin" && path.startsWith("/auth/") && typeof data?.token === "string") {
    setPlatformToken(data.token);
  }
  return data as T;
}

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
