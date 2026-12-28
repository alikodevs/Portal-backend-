import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Download, Plus, Sparkles } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { loadFirms } from "@/lib/platform/catalog";
import { useCan } from "@/lib/platform/auth";
import { date, money } from "@/lib/platform/format";
import type { Firm, FirmStatus, PortalStatus } from "@/lib/platform/types";
import { usePractices } from "@/lib/platform/practices";
import {
  Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, SearchInput, Select, Skeleton, StatusBadge, Table, Td, Th, Toggle, useToast, cx,
} from "@/components/platform/ui";

const STATUS_TABS: (FirmStatus | "")[] = ["", "ACTIVE", "TRIAL", "ONBOARDING", "PAST_DUE", "SUSPENDED", "CANCELLED"];
const STATUS_LABEL: Record<string, string> = { "": "All", ACTIVE: "Active", TRIAL: "Trial", ONBOARDING: "Onboarding", PAST_DUE: "Past due", SUSPENDED: "Suspended", CANCELLED: "Cancelled" };

export default function Firms() {
  const state = useListState({ recent: "Date added", name: "Name", mrr: "Revenue", status: "Status", trialEndsAt: "Trial end" });
  const can = useCan();
  const [creating, setCreating] = useState(false);
  const q = state.query.q;
  const status = state.params.get("status") ?? "";
  const list = usePagedList("firms", "/firms", state, { status }, true, loadFirms);
  return (
    <>
      <PageHeader title="Firms" sub="Every law firm using Practice Portal, with its plan, users and revenue."
        actions={can("firms:write") && <><ImportFromPortal /><Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>Add firm</Button></>} />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="flex flex-wrap gap-1">
            {STATUS_TABS.map((s) => (
              <button key={s || "all"} onClick={() => state.change({ status: s })}
                className={cx("rounded-full px-3 py-1.5 text-[13px] font-semibold", status === s ? "bg-navy text-white" : "text-sub hover:bg-cream hover:text-ink")}>{STATUS_LABEL[s]}</button>
            ))}
          </div>
          <SearchInput className="ml-auto w-full sm:w-64" value={state.search} onChange={state.setSearch} placeholder="Search firms" />
          <ListControls state={state} />
        </div>
        {list.error ? <div className="p-4"><ErrorNote error={list.error} retry={() => list.refetch()} /></div> : !list.data ? (
          <div className="space-y-2 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : list.data.items.length === 0 ? (
          <Empty icon={<Building2 size={22} />} title={q || status ? "No firms match" : "No firms yet"} text={q || status ? "Try another search or status." : "Add your first firm, or convert a lead."} />
        ) : (
          <>
            <Table>
              <thead><tr><Th>Firm</Th><Th>Status</Th><Th>Plan</Th><Th className="text-right">Users</Th><Th className="text-right">MRR</Th><Th>Owner</Th><Th>Since</Th></tr></thead>
              <tbody>
                {list.data.items.map((f) => (
                  <tr key={f.id} className="hover:bg-cream/60">
                    <Td>
                      <Link to={`/platform/firms/${f.id}`} className="font-semibold text-ink hover:text-flame">{f.name}</Link>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-sub">{[f.city, f.state].filter(Boolean).join(", ") || "—"}{f.founding && <Badge tone="orange"><Sparkles size={11} aria-hidden />Founding</Badge>}</div>
                    </Td>
                    <Td><StatusBadge status={f.status} /></Td>
                    <Td>{f.subscription ? <span>{f.subscription.plan.name}<span className="text-sub"> · {f.subscription.interval === "YEAR" ? "yearly" : "monthly"}</span></span> : <span className="text-sub">No plan</span>}</Td>
                    <Td className="text-right tabular-nums">
                      <span className={cx(f.subscription?.seats != null && (f.usersCount ?? 0) > f.subscription.seats && "font-bold text-rose-600")}>{f.usersCount ?? 0}</span>
                      <span className="text-sub"> / {f.subscription?.seats ?? "—"}</span>
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">{f.mrr ? money(f.mrr) : "—"}</Td>
                    <Td><span className="block">{f.ownerName}</span><span className="text-[12.5px] text-sub">{f.ownerEmail}</span></Td>
                    <Td className="whitespace-nowrap text-sub">{date(f.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <ListFooter state={state} total={list.data.total} />
          </>
        )}
      </Card>
      <FirmForm open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

export function FirmForm({ open, onClose, firm }: { open: boolean; onClose: () => void; firm?: Firm }) {
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const practices = usePractices();
  const [f, setF] = useState(() => ({
    name: firm?.name ?? "", ownerName: firm?.ownerName ?? "", ownerEmail: firm?.ownerEmail ?? "", phone: firm?.phone ?? "", website: firm?.website ?? "",
    city: firm?.city ?? "Seattle", state: firm?.state ?? "WA", size: firm?.size ?? "", practiceAreas: firm?.practiceAreas ?? [], founding: firm?.founding ?? true,
    status: "ONBOARDING", tenantId: firm?.tenantId ?? "", appUrl: firm?.appUrl ?? "", notes: firm?.notes ?? "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => {
      const body = { ...f, phone: f.phone || null, website: f.website || null, tenantId: f.tenantId || null, appUrl: f.appUrl || null, notes: f.notes || null, size: f.size || null };
      return firm ? api<Firm>(`/firms/${firm.id}`, { method: "PATCH", body: { ...body, status: undefined } }) : api<Firm>("/firms", { method: "POST", body });
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["firms"] }); qc.invalidateQueries({ queryKey: ["firm", r.id] }); qc.invalidateQueries({ queryKey: ["overview"] });
      toast(firm ? "Firm updated" : `${r.name} added`);
      onClose();
      if (!firm) nav(`/platform/firms/${r.id}`);
    },
    onError: (e: ApiError) => setErrors(e.fields),
  });
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => { e.preventDefault(); setErrors({}); m.mutate(); };
  return (
    <Modal open={open} onClose={onClose} wide title={firm ? "Edit firm" : "Add a firm"} sub={firm ? undefined : "The owner is added as the firm's first user."}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button form="firm-form" type="submit" loading={m.isPending}>{firm ? "Save changes" : "Add firm"}</Button></>}>
      {m.error && !Object.keys(errors).length && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{(m.error as Error).message}</p>}
      <form id="firm-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Firm name" htmlFor="fn" error={errors.name}><Input id="fn" value={f.name} onChange={up("name")} invalid={!!errors.name} /></Field>
        <Field label="Owner name" htmlFor="on" error={errors.ownerName}><Input id="on" value={f.ownerName} onChange={up("ownerName")} invalid={!!errors.ownerName} /></Field>
        <Field label="Owner email" htmlFor="oe" error={errors.ownerEmail}><Input id="oe" type="email" value={f.ownerEmail} onChange={up("ownerEmail")} invalid={!!errors.ownerEmail} /></Field>
        <Field label="Phone" htmlFor="ph"><Input id="ph" type="tel" value={f.phone} onChange={up("phone")} /></Field>
        <Field label="Website" htmlFor="ws"><Input id="ws" value={f.website} onChange={up("website")} placeholder="firm.com" /></Field>
        <div className="grid grid-cols-[1fr_80px] gap-3">
          <Field label="City" htmlFor="ci"><Input id="ci" value={f.city} onChange={up("city")} /></Field>
          <Field label="State" htmlFor="st"><Input id="st" maxLength={2} value={f.state} onChange={(e) => setF({ ...f, state: e.target.value.toUpperCase() })} /></Field>
        </div>
        <Field label="Firm size" htmlFor="sz"><Select id="sz" value={f.size} onChange={up("size")}><option value="">Not set</option>{["Just me", "2–5", "6–20", "21+"].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Practice areas">
          <div className="flex flex-wrap gap-2">
            {practices.map((p) => {
              const on = f.practiceAreas.includes(p.slug);
              return <button type="button" key={p.slug} aria-pressed={on} onClick={() => setF({ ...f, practiceAreas: on ? f.practiceAreas.filter((x) => x !== p.slug) : [...f.practiceAreas, p.slug] })}
                className={cx("rounded-full border px-3 py-1.5 text-[13px] font-semibold", on ? "border-navy bg-navy text-white" : "border-line text-sub hover:text-ink")}>{p.name}</button>;
            })}
          </div>
        </Field>
        {!firm && (
          <Field label="Start as" htmlFor="ss" hint="Trial length comes from Settings."><Select id="ss" value={f.status} onChange={up("status")}><option value="ONBOARDING">Onboarding</option><option value="TRIAL">Trial</option><option value="ACTIVE">Active</option></Select></Field>
        )}
        <div className="flex items-end pb-1"><Toggle checked={f.founding} onChange={(v) => setF({ ...f, founding: v })} label="Founding firm" description="Gets the founding discount at checkout." /></div>
        <Field label="Workspace address" htmlFor="au" hint="Where the firm signs in. Optional."><Input id="au" value={f.appUrl} onChange={up("appUrl")} placeholder="https://…" /></Field>
        <Field className="sm:col-span-2" label="Internal notes" htmlFor="nt"><textarea id="nt" rows={3} value={f.notes} onChange={up("notes")} className="w-full rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-navy focus:ring-4 focus:ring-navy/10" /></Field>
      </form>
    </Modal>
  );
}

/** Adds a firm here for each firm already running in the portal. Shown when the portal connection supports listing. */
function ImportFromPortal() {
  const qc = useQueryClient();
  const toast = useToast();
  const status = useQuery({ queryKey: ["portal-status"], queryFn: () => api<PortalStatus>("/firms/portal/status"), staleTime: 60_000 });
  const run = useMutation({
    mutationFn: () => api<{ added: string[]; skipped: string[] }>("/firms/import-portal", { method: "POST" }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["firms"] }); qc.invalidateQueries({ queryKey: ["overview"] });
      toast(r.added.length ? `Imported ${r.added.length} ${r.added.length === 1 ? "firm" : "firms"}: ${r.added.join(", ")}` : "Every portal firm is already here.");
      if (r.skipped.length) toast(`Skipped ${r.skipped.join(", ")}`, "error");
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  if (!status.data?.canImport) return null;
  return <Button variant="outline" icon={<Download size={16} />} loading={run.isPending} onClick={() => run.mutate()}>Import from portal</Button>;
}
