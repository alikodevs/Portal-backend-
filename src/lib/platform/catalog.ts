import { api, type Page } from "./api";
import type { Firm, Lead, Plan } from "./types";

type ListResult<T> = { success: boolean; data: T[] };

function rows<T>(result: ListResult<T>, name: string) {
  if (!result?.success || !Array.isArray(result.data)) throw new Error(`The server returned an invalid ${name} list.`);
  return result.data;
}

type Entry = { key: string; label: string; draft: unknown; published: unknown; changed: boolean; updatedAt: string | null; publishedAt: string | null };
type Content = {
  entries: Entry[];
  icons: string[];
  lastRelease: { id: string; createdAt: string; publishedBy: string | null; note: string | null } | null;
  readOnly?: boolean;
};
type ServerEntry = { key: string; title: string | null; body: unknown; published: boolean; updatedAt: string };

export async function loadContent(): Promise<Content> {
  const result = await api<Content | ListResult<ServerEntry>>("/content");
  if ("entries" in result && Array.isArray(result.entries)) return result;
  if (!("data" in result)) throw new Error("The server returned an invalid website response.");
  // The subscription server stores one version per section. It has no draft or release API.
  const entries = rows(result, "website").map((section) => ({
    key: section.key, label: section.title || section.key, updatedAt: section.updatedAt,
    published: section.published ? section.body : null, draft: section.body, changed: false, publishedAt: null,
  }));
  return { entries, icons: [], lastRelease: null, readOnly: true };
}

type ServerPlan = { id: string; name: string; key: string; monthlyPrice: string | number; active: boolean; features: unknown };
type Plans = { items: Plan[]; stripeEnabled: boolean; stripeMode?: "test" | "live" | null; catalog?: ServerPlan[] };

export async function loadPlans(): Promise<Plans> {
  const result = await api<Plans | ListResult<ServerPlan>>("/plans");
  if ("items" in result && Array.isArray(result.items)) return result;
  if (!("data" in result)) throw new Error("The server returned an invalid plan response.");
  // Flat monthly plans cannot be sold through the legacy per-seat checkout.
  return { items: [], stripeEnabled: false, catalog: rows(result, "plan") };
}

type ServerFirm = Pick<Firm, "id" | "name" | "status" | "createdAt"> & {
  subscriptions: { status: string; plan: { name: string; monthlyPrice: string; billingInterval: string } }[];
  users: { name: string; email: string }[];
  _count: { users: number };
};
type FirmRow = Pick<Firm, "id" | "name" | "status" | "createdAt" | "usersCount" | "ownerName" | "ownerEmail" | "mrr">
  & Partial<Pick<Firm, "city" | "state" | "founding">>
  & { subscription: { plan: { name: string }; interval: string; seats?: number } | null };
type FirmFilters = { q?: string; status?: string; sort: string; direction?: string; page?: number; pageSize: number };

export async function loadFirms(filters: FirmFilters, signal?: AbortSignal): Promise<Page<FirmRow>> {
  const result = await api<Page<FirmRow> | ListResult<ServerFirm>>("/firms", { query: filters, signal });
  if ("items" in result && Array.isArray(result.items)) return result;
  if (!("data" in result)) throw new Error("The server returned an invalid firm response.");
  const { page = 1, pageSize, sort, status, q = "" } = filters;
  const search = q.trim().toLowerCase();
  const firms = rows(result, "firm").map((firm) => {
    const paid = firm.subscriptions.filter((s) => ["ACTIVE", "PAST_DUE"].includes(s.status));
    const plan = paid[0]?.plan;
    return {
      ...firm, ownerName: firm.users[0]?.name ?? "", ownerEmail: firm.users[0]?.email ?? "",
      usersCount: firm._count.users,
      subscription: plan ? { plan, interval: plan.billingInterval.toUpperCase() } : null,
      mrr: paid.reduce((total, s) => total + Math.round(Number(s.plan.monthlyPrice) * 100), 0),
    };
  }).filter((f) => (!status || f.status === status) &&
    [f.name, f.ownerName, f.ownerEmail].some((value) => value.toLowerCase().includes(search)));
  if (sort === "name") firms.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "mrr") firms.sort((a, b) => b.mrr - a.mrr);
  return { items: firms.slice((page - 1) * pageSize, page * pageSize), total: firms.length, page, pageSize };
}

type ServerLead = Pick<Lead, "id" | "email" | "fullName" | "createdAt"> & { firmName: string | null; status: Lead["stage"] };
export type LeadRow = Pick<Lead, "id" | "email" | "fullName" | "createdAt" | "firmName" | "stage" | "practiceAreas">
  & Partial<Pick<Lead, "firmId" | "owner" | "firmSize" | "nextStepAt" | "kind">>;

export async function loadLeads(q: string, kind: string, options: { stage?: string; page?: number; pageSize?: number; sort?: string; direction?: string } = {}, signal?: AbortSignal): Promise<Page<LeadRow>> {
  const result = await api<Page<LeadRow> | ListResult<ServerLead>>("/leads", { query: { ...options, q, kind }, signal });
  if ("items" in result && Array.isArray(result.items)) return result;
  if (!("data" in result)) throw new Error("The server returned an invalid lead response.");
  const search = q.trim().toLowerCase();
  const items = rows(result, "lead").filter((lead) => !kind &&
    [lead.fullName, lead.email, lead.firmName ?? ""].some((value) => value.toLowerCase().includes(search)))
    .map((lead) => ({ ...lead, firmName: lead.firmName || lead.fullName, stage: lead.status, practiceAreas: [] }));
  const filtered = items.filter(item => !options.stage || item.stage === options.stage);
  const { page = 1, pageSize = 25 } = options;
  return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pageSize };
}
