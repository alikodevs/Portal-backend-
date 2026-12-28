import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, RefreshCw, Star, Trash2, X } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { loadPlans } from "@/lib/platform/catalog";
import { useCan } from "@/lib/platform/auth";
import type { Plan } from "@/lib/platform/types";
import { Badge, Button, Card, Confirm, ErrorNote, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, StatusBadge, Toggle, useToast, cx } from "@/components/platform/ui";

export default function Plans() {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["plans"], queryFn: loadPlans });
  const [edit, setEdit] = useState<Plan | "new" | null>(null);
  const sync = useMutation({
    mutationFn: (id: string) => api<Plan>(`/plans/${id}/sync-stripe`, { method: "POST" }),
    onSuccess: (p) => { qc.invalidateQueries({ queryKey: ["plans"] }); toast(`${p.name} is in sync with Stripe`); },
    onError: (e: Error) => toast(e.message, "error"),
  });
  if (q.data?.catalog) return (
    <>
      <PageHeader title="Plans and pricing" sub="Monthly subscription prices by firm." />
      {!q.data.catalog.length && <Card>No subscription plans yet.</Card>}
      <div className="grid gap-4 md:grid-cols-3">
        {q.data.catalog.map((plan) => (
          <Card key={plan.id}>
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold">{plan.name}</h2>
              <StatusBadge status={plan.active ? "ACTIVE" : "ARCHIVED"} />
            </div>
            <p className="mt-5 text-2xl font-bold">${Number(plan.monthlyPrice).toFixed(2)}<span className="text-sm text-sub"> / month</span></p>
            {Array.isArray(plan.features) && plan.features.map((feature) => typeof feature === "string" && <p className="mt-2 text-sm" key={feature}>{feature}</p>)}
          </Card>
        ))}
      </div>
    </>
  );
  return (
    <>
      <PageHeader title="Plans and pricing" sub="What firms pay per user. Changes here update the website pricing page within a minute."
        actions={can("plans:write") && <Button icon={<Plus size={16} />} onClick={() => setEdit("new")}>New plan</Button>} />
      {q.data && !q.data.stripeEnabled && <div className="mb-4"><Notice tone="warn">Stripe isn't connected, so plans aren't for sale through checkout yet. You can still edit them and track subscriptions by hand.</Notice></div>}
      {q.data?.stripeMode === "test" && <div className="mb-4"><Notice>Stripe test mode is active. Use “Add to Stripe” to create test prices for checkout.</Notice></div>}
      {q.error ? <ErrorNote error={q.error} /> : !q.data ? <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96" />)}</div> : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((p) => {
            const synced = Boolean(p.stripeMonthlyPriceId && p.stripeYearlyPriceId);
            return (
              <Card key={p.id} className={cx(p.highlight && "ring-2 ring-flame")}>
                <div className="flex items-start justify-between gap-2">
                  <div><h2 className="flex items-center gap-2 text-xl font-extrabold">{p.name}{p.highlight && <Star size={16} className="fill-flame text-flame" aria-label="Highlighted on the website" />}</h2><p className="text-sm text-sub">{p.tagline}</p></div>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-cream p-3"><p className="text-[12px] text-sub">Billed yearly</p><p className="text-2xl font-extrabold">${p.yearlyPrice}<span className="text-sm font-semibold text-sub">/user/mo</span></p></div>
                  <div className="rounded-xl bg-cream p-3"><p className="text-[12px] text-sub">Billed monthly</p><p className="text-2xl font-extrabold">${p.monthlyPrice}<span className="text-sm font-semibold text-sub">/user/mo</span></p></div>
                </div>
                <p className="mt-3 text-[13px] text-sub">{p.minSeats === p.maxSeats ? `${p.minSeats} user` : `${p.minSeats}–${p.maxSeats ?? "any"} users`} · {p.subscriptions ?? 0} {p.subscriptions === 1 ? "firm" : "firms"} on this plan</p>
                <ul className="mt-4 space-y-1.5">{p.features.map((f) => <li key={f} className="flex gap-2 text-sm"><Check size={16} className="mt-0.5 flex-none text-flame" aria-hidden />{f}</li>)}</ul>
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  {synced ? <Badge tone="green" dot>In Stripe</Badge> : <Badge tone="gray" dot>Not in Stripe yet</Badge>}
                  <div className="ml-auto flex gap-2">
                    {can("plans:write") && q.data.stripeEnabled && p.status === "ACTIVE" && <Button size="sm" variant="outline" icon={<RefreshCw size={14} />} loading={sync.isPending && sync.variables === p.id} onClick={() => sync.mutate(p.id)}>{synced ? "Re-sync" : "Add to Stripe"}</Button>}
                    {can("plans:write") && <Button size="sm" onClick={() => setEdit(p)}>Edit</Button>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {edit && <PlanForm plan={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function PlanForm({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [p, setP] = useState(() => plan ?? {
    code: "", name: "", tagline: "", monthlyPrice: 0, yearlyPrice: 0, features: [""], highlight: false, status: "ACTIVE" as const, sortOrder: 10, minSeats: 1, maxSeats: null as number | null,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [del, setDel] = useState(false);
  const save = useMutation({
    mutationFn: () => {
      const body = { code: p.code, name: p.name, tagline: p.tagline, monthlyPrice: Number(p.monthlyPrice), yearlyPrice: Number(p.yearlyPrice), features: p.features.map((f) => f.trim()).filter(Boolean), highlight: p.highlight, status: p.status, sortOrder: Number(p.sortOrder), minSeats: Number(p.minSeats), maxSeats: p.maxSeats === null || (p.maxSeats as unknown) === "" ? null : Number(p.maxSeats) };
      return plan ? api<Plan & { needsStripeSync?: boolean; stripeError?: string | null }>(`/plans/${plan.id}`, { method: "PATCH", body }) : api<Plan & { stripeError?: string | null }>("/plans", { method: "POST", body });
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["plans"] });
      if (r.stripeError) toast(`Saved, but Stripe didn't accept it: ${r.stripeError}`, "error");
      else toast("needsStripeSync" in r && r.needsStripeSync ? "Plan saved. Sync the new prices to Stripe before checkout." : "Plan saved");
      onClose();
    },
    onError: (e: ApiError) => setErrors(e.fields),
  });
  const remove = useMutation({
    mutationFn: () => api(`/plans/${plan!.id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["plans"] }); toast("Plan deleted"); onClose(); },
    onError: (e: Error) => { toast(e.message, "error"); setDel(false); },
  });
  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => setP({ ...p, [k]: v });
  return (
    <Modal open onClose={onClose} wide title={plan ? `Edit ${plan.name}` : "New plan"} sub="Prices are whole dollars per user per month."
      footer={<>{plan && <Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 size={15} />} onClick={() => setDel(true)}>Delete</Button>}<Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={save.isPending} onClick={() => { setErrors({}); save.mutate(); }}>Save plan</Button></>}>
      {save.error && !Object.keys(errors).length && <p role="alert" className="mb-3 text-sm text-rose-600">{(save.error as Error).message}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name" htmlFor="pn" error={errors.name}><Input id="pn" value={p.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Code" htmlFor="pc" error={errors.code} hint="Used in links, e.g. practice"><Input id="pc" value={p.code} disabled={!!plan} onChange={(e) => set("code", e.target.value.toLowerCase())} /></Field>
        <Field label="Status" htmlFor="ps"><Select id="ps" value={p.status} onChange={(e) => set("status", e.target.value as Plan["status"])}><option value="ACTIVE">For sale</option><option value="COMING_SOON">Coming soon (waitlist)</option><option value="ARCHIVED">Archived (hidden)</option></Select></Field>
        <Field className="sm:col-span-3" label="Who it's for" htmlFor="pt" error={errors.tagline}><Input id="pt" value={p.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="For firms of 2–20" /></Field>
        <Field label="Monthly billing ($/user/mo)" htmlFor="pm" error={errors.monthlyPrice}><Input id="pm" type="number" min={0} value={p.monthlyPrice} onChange={(e) => set("monthlyPrice", Number(e.target.value))} /></Field>
        <Field label="Yearly billing ($/user/mo)" htmlFor="py" error={errors.yearlyPrice}><Input id="py" type="number" min={0} value={p.yearlyPrice} onChange={(e) => set("yearlyPrice", Number(e.target.value))} /></Field>
        <Field label="Order on website" htmlFor="po"><Input id="po" type="number" min={0} value={p.sortOrder} onChange={(e) => set("sortOrder", Number(e.target.value))} /></Field>
        <Field label="Min users" htmlFor="pmi"><Input id="pmi" type="number" min={1} value={p.minSeats} onChange={(e) => set("minSeats", Number(e.target.value))} /></Field>
        <Field label="Max users" htmlFor="pma" error={errors.maxSeats} hint="Empty for no limit"><Input id="pma" type="number" min={1} value={p.maxSeats ?? ""} onChange={(e) => set("maxSeats", e.target.value === "" ? null : Number(e.target.value))} /></Field>
        <div className="flex items-end pb-2"><Toggle checked={p.highlight} onChange={(v) => set("highlight", v)} label="Highlight on website" description="Marked “Most firms”" /></div>
        <Field className="sm:col-span-3" label="Features shown on the pricing page">
          <div className="space-y-2">
            {p.features.map((f, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label={`Feature ${i + 1}`} value={f} onChange={(e) => set("features", p.features.map((x, j) => (j === i ? e.target.value : x)))} />
                <Button variant="ghost" aria-label="Remove feature" onClick={() => set("features", p.features.filter((_, j) => j !== i))}><X size={16} /></Button>
              </div>
            ))}
            {p.features.length < 12 && <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => set("features", [...p.features, ""])}>Add feature</Button>}
          </div>
        </Field>
      </div>
      {plan?.stripeProductId && <p className="mt-4 text-[12.5px] text-sub">Sync the plan after changing prices. Existing subscriptions keep their current price.</p>}
      <Confirm open={del} onClose={() => setDel(false)} onConfirm={() => remove.mutate()} loading={remove.isPending} danger title={`Delete ${plan?.name}?`} confirmLabel="Delete plan"
        text="Only plans no firm has ever subscribed to can be deleted. Otherwise, archive it." />
    </Modal>
  );
}
