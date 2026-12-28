/**
 * Preview mode: answers the dashboard's API calls from bundled sample data so the
 * dashboard can be shown without a server (build with `npm run build:demo`).
 * Edits apply in memory for the session and are lost on reload.
 */
import fixtures from "./platformFixtures.json";
import { ApiError } from "@/lib/platform/api";

type Obj = Record<string, unknown>;
type Opts = { method?: string; body?: unknown; query?: Record<string, unknown> };

const db: Record<string, unknown> = structuredClone(fixtures) as Record<string, unknown>;
let signedIn = true;

const LISTS: Record<string, string> = {
  "/firms": "/firms", "/support": "/support", "/users": "/users",
  "/billing/invoices": "/billing/invoices", "/audit": "/audit",
};

function filterItems(items: Obj[], q: Record<string, unknown>) {
  let out = items;
  for (const key of ["status", "stage", "kind", "role", "firmId", "category", "priority", "entityType"]) {
    const v = q[key];
    if (v === undefined || v === null || v === "") continue;
    if (key === "status" && v === "OVERDUE") {
      out = out.filter(i => i.status === "OVERDUE" || (i.status === "OPEN" && Date.parse(String(i.dueDate)) < Date.now()));
      continue;
    }
    if (key === "status" && v === "REVOKED") {
      out = out.filter(i => i.status === "INVITED" && !i.inviteExpires);
      continue;
    }
    const wanted = String(v).split(",");
    out = out.filter((i) => wanted.includes(String(i[key])));
  }
  if (q.q) {
    const needle = String(q.q).toLowerCase();
    out = out.filter((i) => JSON.stringify(i).toLowerCase().includes(needle));
  }
  return out;
}

function page(items: Obj[], q: Record<string, unknown>) {
  const pageNo = Math.max(1, Number(q.page ?? 1));
  const size = Math.max(1, Number(q.pageSize ?? 25));
  const field = String(q.sort === "recent" ? "createdAt" : q.sort ?? "");
  const value = (row: Obj) => {
    const v = row[field] ?? (field === "fullName" ? row.name : field === "amount" ? row.amountDue : undefined);
    return v && typeof v === "object" ? (v as Obj).name : v;
  };
  const ordered = field ? [...items].sort((a, b) => {
    const left = value(a), right = value(b);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return String(left).localeCompare(String(right), undefined, { numeric: true }) * (q.direction === "asc" ? 1 : -1);
  }) : items;
  return { items: ordered.slice((pageNo - 1) * size, pageNo * size), total: items.length, page: pageNo, pageSize: size };
}

/** Apply a patch to every object in the sample data with this id. */
function patchEverywhere(id: string, patch: Obj) {
  let found: Obj | undefined;
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Obj;
      if (o.id === id) { Object.assign(o, patch); found ??= o; }
      Object.values(o).forEach(walk);
    }
  };
  walk(db);
  return found;
}

const wait = () => new Promise((r) => setTimeout(r, 120));

export async function demoApi<T>(path: string, { method = "GET", body, query = {} }: Opts): Promise<T> {
  await wait();
  const q = query as Record<string, unknown>;

  if (method === "GET") {
    if (path === "/auth/me") {
      if (!signedIn) throw new ApiError(401, "Sign in to continue.");
      return db["/auth/me"] as T;
    }
    if (path === "/leads") {
      const items = ((db["/leads"] as { items: Obj[] }).items);
      return (q.board ? { items: filterItems(items, q), total: items.length, page: 1, pageSize: items.length } : page(filterItems(items, q), q)) as T;
    }
    if (LISTS[path]) return page(filterItems((db[LISTS[path]] as { items: Obj[] }).items, q), q) as T;
    if (path === "/billing/subscriptions" || path === "/team") {
      const rows = filterItems(db[path] as Obj[], q);
      return (q.page ? page(rows, q) : rows) as T;
    }
    if (path in db) return db[path] as T;
    if (path.startsWith("/auth/invite/")) throw new ApiError(404, "This invitation isn't available in the preview.");
    throw new ApiError(404, "This isn't available in the preview.");
  }

  // Writes
  if (path === "/auth/login") { signedIn = true; return { ok: true } as T; }
  if (path === "/auth/logout") { signedIn = false; return { ok: true } as T; }

  const id = path.split("/").find((s) => /^[0-9a-f-]{36}$/.test(s));
  if ((method === "PATCH" || method === "PUT") && id && body && typeof body === "object") {
    const updated = patchEverywhere(id, body as Obj);
    if (updated) return updated as T;
  }
  if (path.startsWith("/content/") && method === "PUT") {
    const key = path.split("/")[2];
    const list = db["/content"] as { entries?: Obj[] } | undefined;
    const entry = list?.entries?.find((e) => e.key === key);
    if (entry) Object.assign(entry, { draft: (body as Obj)?.data ?? body, changed: true, updatedAt: new Date().toISOString() });
  }

  const firstFirm = ((db["/firms"] as { items: Obj[] }).items[0]?.id as string) ?? "";
  return {
    ok: true, ...(body && typeof body === "object" ? (body as Obj) : {}),
    id: id ?? firstFirm, emailed: false, overSeats: false,
    url: "https://practiceportal.alikohub.com", inviteUrl: "https://admin.practiceportal.alikohub.com/accept-invite?token=preview",
    secret: "PREVIEWONLY", qr: "",
  } as T;
}
