import { MemberEditor } from "@/components/platform/MemberEditor";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CreditCard, ExternalLink, Link2, Mail, MoreHorizontal, Pencil, Phone, Plus, ShieldOff, Sparkles, Trash2, UserPlus, Users,
} from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useCan } from "@/lib/platform/auth";
import { ago, date, dateTime, daysUntil, money, titleCase } from "@/lib/platform/format";
import { practiceName, usePractices } from "@/lib/platform/practices";
import type { Firm, FirmDetail as FD, FirmUser, PortalStatus } from "@/lib/platform/types";
import { loadPlans } from "@/lib/platform/catalog";
import {
  Avatar, Badge, Button, Card, CardHeader, Confirm, Empty, ErrorNote, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, StatusBadge, Table, Tabs, Td, Th, Toggle, useToast, cx,
} from "@/components/platform/ui";
import { FirmForm } from "./Firms";

type Tab = "overview" | "users" | "billing" | "support" | "activity";

export default function FirmDetail() {
  const { id = "" } = useParams();
  const can = useCan();
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const q = useQuery({ queryKey: ["firm", id], queryFn: () => api<FD>(`/firms/${id}`) });
  const practices = usePractices();
  if (q.error) return <ErrorNote error={q.error} retry={() => q.refetch()} />;
  const f = q.data;
  if (!f) return <><Skeleton className="mb-6 h-14 w-80" /><Skeleton className="h-64" /></>;
  const sub = f.subscription;
  const over = sub ? f.seatsUsed > sub.seats : false;
  const trialDays = daysUntil(f.trialEndsAt);

  return (
    <>
      <PageHeader back={{ to: "/platform/firms", label: "Firms" }}
        title={<span className="flex flex-wrap items-center gap-3">{f.name}<StatusBadge status={f.status} />{f.founding && <Badge tone="orange"><Sparkles size={12} aria-hidden />Founding</Badge>}</span>}
        sub={[f.city && `${f.city}, ${f.state}`, f.size && `${f.size} people`, `Customer since ${date(f.createdAt)}`].filter(Boolean).join(" · ")}
        actions={<>
          {f.appUrl && <a href={f.appUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-cream">Open workspace<ExternalLink size={15} aria-hidden /></a>}
          {can("firms:write") && <Button variant="outline" icon={<Pencil size={15} />} onClick={() => setEditing(true)}>Edit</Button>}
          {can("firms:write") && <Button variant="outline" icon={<MoreHorizontal size={16} />} onClick={() => setStatusOpen(true)}>Status</Button>}
        </>} />

      <PortalLink firm={f} />
      {f.status === "PAST_DUE" && <div className="mb-4"><Notice tone="warn"><b>Payment failed.</b> Stripe is retrying automatically. Send the billing link from the Billing tab so the owner can update their card.</Notice></div>}
      {f.status === "TRIAL" && trialDays !== null && <div className="mb-4"><Notice>Trial ends {trialDays <= 0 ? "today" : `in ${trialDays} days`} ({date(f.trialEndsAt)}). {sub?.stripeSubscriptionId ? "Stripe will start billing automatically." : "Send a checkout link to start billing."}</Notice></div>}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Mini label="Plan" value={sub ? `${sub.plan.name} · ${sub.interval === "YEAR" ? "yearly" : "monthly"}` : "No plan yet"} />
        <Mini label="Monthly revenue" value={f.mrr ? money(f.mrr) : "—"} foot={sub?.discountPercent ? `${sub.discountPercent}% founding discount${sub.discountEndsAt ? ` until ${date(sub.discountEndsAt)}` : ""}` : undefined} />
        <Mini label="Users" value={<span className={cx(over && "text-rose-600")}>{f.seatsUsed} of {sub?.seats ?? "—"}</span>} foot={over ? "More users than paid seats" : undefined} />
        <Mini label="Next renewal" value={sub?.currentPeriodEnd ? date(sub.currentPeriodEnd) : "—"} foot={sub?.cancelAtPeriodEnd ? "Cancels at period end" : undefined} />
      </div>

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { key: "overview", label: "Overview" }, { key: "users", label: "Users", count: f.users.length },
        { key: "billing", label: "Subscription and invoices", count: f.invoices.length }, { key: "support", label: "Support", count: f.tickets.length },
        { key: "activity", label: "Activity" },
      ]} />

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <Card>
            <CardHeader title="Practice areas" sub="Turned on in this firm's workspace" />
            <div className="flex flex-wrap gap-2">
              {f.practiceAreas.length ? f.practiceAreas.map((p) => <Badge key={p} tone="gray">{practiceName(p, practices)}</Badge>) : <span className="text-sm text-sub">None set</span>}
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Info label="Owner"><b>{f.ownerName}</b><a className="mt-0.5 flex items-center gap-1.5 text-flame hover:underline" href={`mailto:${f.ownerEmail}`}><Mail size={14} aria-hidden />{f.ownerEmail}</a>{f.phone && <span className="mt-0.5 flex items-center gap-1.5 text-sub"><Phone size={14} aria-hidden />{f.phone}</span>}</Info>
              <Info label="Workspace">{f.tenantId ? <code className="rounded bg-cream px-1.5 py-0.5 text-[12.5px]">{f.tenantId}</code> : <span className="text-sub">Not linked yet</span>}{f.website && <span className="mt-1 block text-sub">{f.website}</span>}</Info>
              <Info label="Stripe customer">{f.stripeCustomerId ? <code className="rounded bg-cream px-1.5 py-0.5 text-[12.5px]">{f.stripeCustomerId}</code> : <span className="text-sub">Not billed through Stripe yet</span>}</Info>
              <Info label="Came from">{f.leads.length ? f.leads.map((l) => <Link key={l.id} to={`/platform/leads/${l.id}`} className="block text-flame hover:underline">{titleCase(l.kind)} request · {date(l.createdAt)}</Link>) : <span className="text-sub">Added by the team</span>}</Info>
            </div>
            {f.notes && <div className="mt-6 rounded-xl bg-cream p-4 text-sm leading-relaxed"><p className="mb-1 text-[12px] font-semibold text-sub">Internal notes</p>{f.notes}</div>}
          </Card>
          <Card>
            <CardHeader title="Recent activity" />
            <Activity items={f.activity.slice(0, 8)} />
          </Card>
        </div>
      )}
      {tab === "users" && <UsersTab firm={f} />}
      {tab === "billing" && <BillingTab firm={f} />}
      {tab === "support" && (
        <Card pad={false}>
          {f.tickets.length === 0 ? <Empty title="No support tickets" text="Tickets from this firm show up here." /> : (
            <Table><thead><tr><Th>Ticket</Th><Th>Status</Th><Th>Priority</Th><Th>Updated</Th></tr></thead><tbody>
              {f.tickets.map((t) => <tr key={t.id}><Td><Link className="font-semibold hover:text-flame" to={`/platform/support/${t.id}`}>#{t.number} {t.subject}</Link></Td><Td><StatusBadge status={t.status} /></Td><Td><StatusBadge status={t.priority} /></Td><Td className="text-sub">{ago(t.updatedAt)}</Td></tr>)}
            </tbody></Table>
          )}
        </Card>
      )}
      {tab === "activity" && <Card><Activity items={f.activity} /></Card>}

      {editing && <FirmForm open onClose={() => setEditing(false)} firm={f} />}
      {statusOpen && <StatusModal firm={f} onClose={() => setStatusOpen(false)} />}
    </>
  );
}

const Mini = ({ label, value, foot }: { label: string; value: React.ReactNode; foot?: string }) => (
  <div className="rounded-2xl border border-line bg-white p-4 shadow-card"><p className="text-[12.5px] font-semibold text-sub">{label}</p><p className="mt-1 text-lg font-extrabold tracking-tight">{value}</p>{foot && <p className="mt-0.5 text-[12px] text-sub">{foot}</p>}</div>
);
const Info = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="text-sm"><p className="mb-1 text-[12px] font-semibold text-sub">{label}</p>{children}</div>;

function Activity({ items }: { items: FD["activity"] }) {
  if (!items.length) return <Empty title="No activity yet" />;
  return (
    <ol className="space-y-3">
      {items.map((a) => <li key={a.id} className="text-sm"><p className="leading-snug">{a.summary}</p><p className="text-[12px] text-sub">{a.actorEmail ?? "System"} · {dateTime(a.createdAt)}</p></li>)}
    </ol>
  );
}

// ---------- status ----------
function StatusModal({ firm, onClose }: { firm: FD; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const [status, setStatus] = useState(firm.status);
  const [reason, setReason] = useState("");
  const [del, setDel] = useState(false);
  const m = useMutation({
    mutationFn: () => api(`/firms/${firm.id}/status`, { method: "POST", body: { status, reason: reason || undefined } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["firm", firm.id] }); qc.invalidateQueries({ queryKey: ["firms"] }); qc.invalidateQueries({ queryKey: ["overview"] }); toast("Status updated"); onClose(); },
  });
  const d = useMutation({
    mutationFn: () => api(`/firms/${firm.id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["firms"] }); toast(`${firm.name} deleted`); nav("/platform/firms"); },
    onError: (e: Error) => { toast(e.message, "error"); setDel(false); },
  });
  return (
    <Modal open onClose={onClose} title="Firm status" sub="Suspending a firm is recorded in the audit log. Workspace access is controlled in the firm app."
      footer={<><Button variant="ghost" className="mr-auto text-rose-600" icon={<Trash2 size={15} />} onClick={() => setDel(true)}>Delete firm</Button><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()} disabled={status === firm.status}>Save status</Button></>}>
      <div className="space-y-4">
        <Field label="Status" htmlFor="fs"><Select id="fs" value={status} onChange={(e) => setStatus(e.target.value as FD["status"])}>
          {["ONBOARDING", "TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </Select></Field>
        <Field label="Reason" htmlFor="fr" hint="Saved in the audit log."><Input id="fr" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={status === "SUSPENDED" ? "e.g. 30 days unpaid" : ""} /></Field>
        {m.error && <p role="alert" className="text-sm text-rose-600">{(m.error as Error).message}</p>}
      </div>
      <Confirm open={del} onClose={() => setDel(false)} onConfirm={() => d.mutate()} loading={d.isPending} danger title={`Delete ${firm.name}?`} confirmLabel="Delete firm"
        text={<>Only unused firms can be deleted. This permanently removes the directory entry and its listed users. Firms with linked records, a workspace or a Stripe customer must be retained. <b>This can't be undone.</b></>} />
    </Modal>
  );
}

// ---------- users ----------
const ROLES = ["OWNER", "ATTORNEY", "STAFF", "BILLING"] as const;
function UsersTab({ firm }: { firm: FD }) {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editingMember, setEditingMember] = useState<FirmUser | null>(null);
  const [remove, setRemove] = useState<FirmUser | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["firm", firm.id] }); qc.invalidateQueries({ queryKey: ["users"] }); qc.invalidateQueries({ queryKey: ["firms"] }); qc.invalidateQueries({ queryKey: ["audit"] }); };
  const upd = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<FirmUser> }) => api(`/firms/${firm.id}/users/${id}`, { method: "PATCH", body }),
    onSuccess: () => { refresh(); toast("User updated"); }, onError: (e: Error) => toast(e.message, "error"),
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/firms/${firm.id}/users/${id}`, { method: "DELETE" }),
    onSuccess: () => { refresh(); toast("User removed"); setRemove(null); },
    onError: (e: Error) => { setRemove(null); toast(e.message, "error"); },
  });
  const seats = firm.subscription?.seats;
  return (
    <Card pad={false}>
      <div className="flex items-center justify-between border-b border-line p-4">
        <p className="text-sm text-sub"><Users size={15} className="mr-1.5 inline" aria-hidden />{firm.seatsUsed} active or invited{seats ? ` · ${seats} paid seats` : ""}</p>
        {can("users:write") && <Button size="sm" icon={<UserPlus size={15} />} onClick={() => setAdding(true)}>Add user</Button>}
      </div>
      {firm.seatsUsed > (seats ?? Infinity) && <div className="p-4 pb-0"><Notice tone="warn">This firm has more users than paid seats. Add seats in the Subscription tab or turn users off.</Notice></div>}
      <Table>
        <thead><tr><Th>Name</Th><Th>Role</Th><Th>Status</Th><Th>Bar number</Th><Th>Last active</Th><Th /></tr></thead>
        <tbody>
          {firm.users.map((u) => (
            <tr key={u.id}>
              <Td><div className="flex items-center gap-3"><Avatar name={u.name} size={30} /><div><b className="block">{u.name}</b><span className="text-[12.5px] text-sub">{u.email}</span></div></div></Td>
              <Td>{can("users:write") ? (
                <Select aria-label={`Role for ${u.name}`} className="h-9 w-32" value={u.role} onChange={(e) => upd.mutate({ id: u.id, body: { role: e.target.value as FirmUser["role"] } })}>
                  {ROLES.map((r) => <option key={r} value={r}>{titleCase(r)}</option>)}
                </Select>) : titleCase(u.role)}</Td>
              <Td><StatusBadge status={u.status} /></Td>
              <Td className="text-sub">{u.barNumber ?? "—"}</Td>
              <Td className="text-sub">{ago(u.lastActiveAt)}</Td>
              <Td className="text-right">{can("users:write") && (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditingMember(u)}>Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => upd.mutate({ id: u.id, body: { status: u.status === "DISABLED" ? "ACTIVE" : "DISABLED" } })}>{u.status === "DISABLED" ? "Turn on" : <><ShieldOff size={14} aria-hidden />Turn off</>}</Button>
                  <Button size="sm" variant="ghost" aria-label={`Remove ${u.name}`} onClick={() => setRemove(u)}><Trash2 size={14} /></Button>
                </div>)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {(adding || editingMember) && <MemberEditor firmId={firm.id} user={editingMember ?? undefined} onClose={() => { setAdding(false); setEditingMember(null); }} />}
      <Confirm open={!!remove} onClose={() => setRemove(null)} onConfirm={() => remove && del.mutate(remove.id)} loading={del.isPending} danger confirmLabel="Remove user"
        title={`Remove ${remove?.name}?`} text="They'll no longer count toward this firm's seats here. To stop them signing in, also remove them in the firm's workspace." />
    </Card>
  );
}

// ---------- subscription and invoices ----------
function BillingTab({ firm }: { firm: FD }) {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const sub = firm.subscription;
  const [edit, setEdit] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [record, setRecord] = useState(false);
  const refresh = () => { for (const key of ["firm", "overview", "firms", "invoices", "subscriptions", "plans"]) void qc.invalidateQueries({ queryKey: [key] }); };
  const portal = useMutation({
    mutationFn: () => api<{ url: string }>(`/firms/${firm.id}/portal-link`, { method: "POST" }),
    onSuccess: async (r) => { try { await navigator.clipboard.writeText(r.url); toast("Billing portal link copied. Send it to the firm owner."); } catch { window.prompt("Billing portal link", r.url); } },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const cancelM = useMutation({
    mutationFn: (atPeriodEnd: boolean) => api(`/firms/${firm.id}/subscription/cancel`, { method: "POST", body: { atPeriodEnd } }),
    onSuccess: () => { refresh(); setCancel(false); toast("Subscription set to cancel"); }, onError: (e: Error) => toast(e.message, "error"),
  });
  const resume = useMutation({ mutationFn: () => api(`/firms/${firm.id}/subscription/resume`, { method: "POST" }), onSuccess: () => { refresh(); toast("Subscription will keep running"); } });
  const markInv = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api(`/billing/invoices/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: () => { refresh(); toast("Invoice updated"); }, onError: (e: Error) => toast(e.message, "error"),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
      <Card>
        <CardHeader title="Subscription" sub={sub?.stripeSubscriptionId ? "Billed through Stripe" : sub ? "Tracked here, not billed through Stripe" : undefined} />
        {!sub ? <Empty icon={<CreditCard size={20} />} title="No subscription yet" text="Send a checkout link so the firm adds a card, or set up the plan by hand." /> : (
          <dl className="space-y-3 text-sm">
            <Row k="Plan">{sub.plan.name}</Row>
            <Row k="Billing">{sub.interval === "YEAR" ? `Yearly · $${sub.plan.yearlyPrice}/user/month` : `Monthly · $${sub.plan.monthlyPrice}/user/month`}</Row>
            <Row k="Paid seats">{sub.seats}</Row>
            <Row k="Status"><StatusBadge status={sub.status} /></Row>
            {sub.discountPercent > 0 && <Row k="Discount">{sub.discountPercent}%{sub.discountEndsAt ? ` until ${date(sub.discountEndsAt)}` : ""}</Row>}
            {sub.trialEndsAt && <Row k="Trial ends">{date(sub.trialEndsAt)}</Row>}
            <Row k="Current period">{sub.currentPeriodStart ? `${date(sub.currentPeriodStart)} – ${date(sub.currentPeriodEnd)}` : "—"}</Row>
            <Row k="Monthly revenue"><b>{money(firm.mrr)}</b></Row>
            {sub.cancelAtPeriodEnd && <Notice tone="warn">Cancels on {date(sub.currentPeriodEnd)}.</Notice>}
          </dl>
        )}
        {can("billing:write") && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {!sub?.stripeSubscriptionId && <Button size="sm" disabled={!firm.stripeEnabled} icon={<Link2 size={15} />} onClick={() => setCheckout(true)}>Send checkout link</Button>}
            {!sub?.stripeSubscriptionId && <Button size="sm" variant="outline" onClick={() => setEdit(true)}>{sub ? "Change plan or seats" : "Set up by hand"}</Button>}
            {firm.stripeCustomerId && <Button size="sm" variant="outline" disabled={!firm.stripeEnabled} loading={portal.isPending} onClick={() => portal.mutate()}>Copy billing portal link</Button>}
            {sub && !sub.cancelAtPeriodEnd && sub.status !== "CANCELED" && <Button size="sm" variant="ghost" disabled={!!sub.stripeSubscriptionId && !firm.stripeEnabled} className="text-rose-600" onClick={() => setCancel(true)}>Cancel</Button>}
            {sub?.cancelAtPeriodEnd && <Button size="sm" variant="ghost" disabled={!!sub.stripeSubscriptionId && !firm.stripeEnabled} loading={resume.isPending} onClick={() => resume.mutate()}>Keep subscription</Button>}
          </div>
        )}
        {!firm.stripeEnabled && can("billing:write") && <p className="mt-3 text-[12.5px] text-sub">Stripe isn't connected yet, so checkout links are off. Add the Stripe keys in the API settings.</p>}
      </Card>
      <Card pad={false}>
        <div className="flex items-center justify-between border-b border-line p-4">
          <h2 className="text-[15px] font-bold">Invoices</h2>
          {can("billing:write") && !sub?.stripeSubscriptionId && <Button size="sm" variant="outline" icon={<Plus size={15} />} onClick={() => setRecord(true)}>Record invoice</Button>}
        </div>
        {firm.invoices.length === 0 ? <Empty title="No invoices yet" text="Stripe invoices appear here automatically." /> : (
          <Table>
            <thead><tr><Th>Invoice</Th><Th>Date</Th><Th className="text-right">Amount</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {firm.invoices.map((i) => {
                const overdue = i.status === "OPEN" && i.dueDate && new Date(i.dueDate) < new Date();
                return (
                  <tr key={i.id}>
                    <Td className="font-semibold">{i.number ?? i.id.slice(0, 8)}{i.attemptCount > 1 && i.status === "OPEN" && <span className="block text-[12px] font-normal text-rose-600">{i.attemptCount} payment attempts</span>}</Td>
                    <Td className="text-sub">{date(i.createdAt)}</Td>
                    <Td className="text-right tabular-nums">{money(i.amountDue, true)}</Td>
                    <Td><StatusBadge status={i.status} overdue={!!overdue} /></Td>
                    <Td className="text-right">
                      {i.hostedUrl ? <a href={i.hostedUrl} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-flame hover:underline">View</a>
                        : can("billing:write") && !i.stripeInvoiceId && i.status === "OPEN" ? <Button size="sm" variant="ghost" onClick={() => {
                          if (window.confirm("Void this unpaid invoice? Its history will be retained.")) markInv.mutate({ id: i.id, status: "VOID" });
                        }}>Void invoice</Button> : null}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      {edit && <SubscriptionModal firm={firm} onClose={() => setEdit(false)} onDone={refresh} />}
      {checkout && <CheckoutModal firm={firm} onClose={() => setCheckout(false)} />}
      {record && <RecordInvoice firmId={firm.id} onClose={() => setRecord(false)} onDone={refresh} />}
      <Confirm open={cancel} onClose={() => setCancel(false)} onConfirm={() => cancelM.mutate(true)} loading={cancelM.isPending} danger confirmLabel="Cancel at period end"
        title={`Cancel ${firm.name}'s subscription?`} text={<>It stays active until {sub?.currentPeriodEnd ? date(sub.currentPeriodEnd) : "the end of the period"}, then stops renewing. You can undo this until then.</>} />
    </div>
  );
}
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex items-center justify-between gap-4"><dt className="text-sub">{k}</dt><dd className="text-right">{children}</dd></div>;

function usePlans() {
  return useQuery({ queryKey: ["plans"], queryFn: loadPlans });
}

function SubscriptionModal({ firm, onClose, onDone }: { firm: FD; onClose: () => void; onDone: () => void }) {
  const plans = usePlans();
  const toast = useToast();
  const sub = firm.subscription;
  const [s, setS] = useState({
    planId: sub?.planId ?? "", interval: sub?.interval ?? "YEAR", seats: sub?.seats ?? Math.max(1, firm.seatsUsed),
    status: sub?.status ?? "ACTIVE", discountPercent: sub?.discountPercent ?? (firm.founding ? firm.foundingDiscountPercent ?? 20 : 0),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Start on the plan that fits the firm's current number of users.
  const fitting = plans.data?.items.find((p) => p.status === "ACTIVE" && s.seats >= p.minSeats && (!p.maxSeats || s.seats <= p.maxSeats)) ?? plans.data?.items[0];
  const m = useMutation({
    mutationFn: () => api(`/firms/${firm.id}/subscription`, { method: "PUT", body: { ...s, planId: s.planId || fitting?.id } }),
    onSuccess: () => { onDone(); toast("Subscription saved"); onClose(); }, onError: (e: ApiError) => setErrors(e.fields),
  });
  const plan = plans.data?.items.find((p) => p.id === (s.planId || fitting?.id));
  const unit = plan ? (s.interval === "YEAR" ? plan.yearlyPrice : plan.monthlyPrice) : 0;
  const monthly = unit * s.seats * (1 - s.discountPercent / 100);
  const stripe = Boolean(sub?.stripeSubscriptionId);
  return (
    <Modal open onClose={onClose} title={sub ? "Change plan or seats" : "Set up a subscription by hand"} sub={stripe ? "Changes go to Stripe right away, with prorated charges." : "For firms paying outside Stripe. Nothing is charged."}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Plan" htmlFor="sp"><Select id="sp" value={s.planId || plan?.id || ""} onChange={(e) => setS({ ...s, planId: e.target.value })}>
          {plans.data?.items.filter((p) => p.status !== "ARCHIVED").map((p) => <option key={p.id} value={p.id}>{p.name} · ${p.monthlyPrice} monthly / ${p.yearlyPrice} yearly{p.status === "COMING_SOON" ? " (coming soon)" : ""}</option>)}
        </Select></Field>
        <Field label="Billing" htmlFor="si"><Select id="si" value={s.interval} onChange={(e) => setS({ ...s, interval: e.target.value as "YEAR" | "MONTH" })}><option value="YEAR">Yearly</option><option value="MONTH">Monthly</option></Select></Field>
        <Field label="Paid seats" htmlFor="ss" error={errors.seats} hint={plan ? (plan.maxSeats === plan.minSeats ? `${plan.name} is for ${plan.minSeats} user` : `${plan.name}: ${plan.minSeats}${plan.maxSeats ? `–${plan.maxSeats}` : "+"} users`) : undefined}><Input id="ss" type="number" min={1} value={s.seats} onChange={(e) => setS({ ...s, seats: Number(e.target.value) })} /></Field>
        {!stripe && <>
          <Field label="Status" htmlFor="st"><Select id="st" value={s.status} onChange={(e) => setS({ ...s, status: e.target.value as typeof s.status })}>{["ACTIVE", "TRIALING", "PAST_DUE", "PAUSED", "CANCELED"].map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</Select></Field>
          <Field label="Discount %" htmlFor="sd"><Input id="sd" type="number" min={0} max={100} value={s.discountPercent} onChange={(e) => setS({ ...s, discountPercent: Number(e.target.value) })} /></Field>
        </>}
      </div>
      <div className="mt-5 rounded-2xl bg-cream p-4 text-sm"><span className="text-sub">Monthly revenue after this change</span><p className="text-2xl font-extrabold">{money(Math.round(monthly * 100))}</p></div>
      {m.error && !Object.keys(errors).length && <p role="alert" className="mt-3 text-sm text-rose-600">{(m.error as Error).message}</p>}
    </Modal>
  );
}

function CheckoutModal({ firm, onClose }: { firm: FD; onClose: () => void }) {
  const plans = usePlans();
  const toast = useToast();
  const [s, setS] = useState({ planId: "", interval: "YEAR" as "YEAR" | "MONTH", seats: Math.max(1, firm.seatsUsed), trialDays: firm.status === "TRIAL" ? Math.max(0, daysUntil(firm.trialEndsAt) ?? 0) : 0, email: firm.stripeMode !== "test" });
  const sellable = plans.data?.items.filter((p) => p.status === "ACTIVE" &&
    (s.interval === "YEAR" ? p.stripeYearlyPriceId : p.stripeMonthlyPriceId)) ?? [];
  const planId = sellable.find((plan) => plan.id === s.planId)?.id ?? sellable[0]?.id;
  const [url, setUrl] = useState("");
  const m = useMutation({
    mutationFn: () => api<{ url: string; emailed: boolean }>(`/firms/${firm.id}/checkout-link`, { method: "POST", body: { ...s, planId } }),
    onSuccess: (r) => { setUrl(r.url); toast(r.emailed ? `Checkout link emailed to ${firm.ownerEmail}` : "Checkout link ready"); },
  });
  return (
    <Modal open onClose={onClose} title="Send a checkout link" sub={firm.stripeMode === "test" ? "Stripe test mode is active. Use test payment details only." : "The firm owner enters payment details on Stripe."}
      footer={url ? <Button onClick={onClose}>Done</Button> : <><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} disabled={!firm.stripeEnabled || !planId || !firm.ownerEmail || plans.isError} onClick={() => m.mutate()}>Create link</Button></>}>
      {url ? (
        <div className="space-y-3">
          <Notice tone={s.email && !m.data?.emailed ? "warn" : "ok"}>{s.email && !m.data?.emailed ? "Link created, but no email was sent. Copy the link to share privately." : "Link created. It works for 24 hours."}</Notice>
          <div className="flex gap-2"><Input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Checkout link" />
            <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(url); toast("Copied"); } catch { /* select fallback */ } }}>Copy</Button></div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {!firm.stripeEnabled && <div className="sm:col-span-2"><Notice tone="warn">Stripe isn't connected yet. Add STRIPE_SECRET_KEY to the API settings first.</Notice></div>}
          {firm.stripeWebhook === false && <div className="sm:col-span-2"><Notice tone="warn">Automatic payment updates are off. Configure the Stripe webhook before relying on subscription changes.</Notice></div>}
          {!firm.ownerEmail && <div className="sm:col-span-2"><Notice tone="warn">Add the firm owner’s email before creating a link.</Notice></div>}
          {plans.error ? <ErrorNote error={plans.error} /> : plans.data && !planId && <div className="sm:col-span-2"><Notice tone="warn">No active plans have a Stripe price for this interval. Open Plans and select “Add to Stripe” or “Re-sync”.</Notice></div>}
          <Field className="sm:col-span-2" label="Plan" htmlFor="cp"><Select id="cp" value={planId ?? ""} disabled={!planId} onChange={(e) => setS({ ...s, planId: e.target.value })}>{sellable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Billing" htmlFor="ci"><Select id="ci" value={s.interval} onChange={(e) => setS({ ...s, interval: e.target.value as "YEAR" | "MONTH" })}><option value="YEAR">Yearly</option><option value="MONTH">Monthly</option></Select></Field>
          <Field label="Seats" htmlFor="cs"><Input id="cs" type="number" min={1} value={s.seats} onChange={(e) => setS({ ...s, seats: Number(e.target.value) })} /></Field>
          <Field label="Free trial days" htmlFor="ct" hint="0 charges right away."><Input id="ct" type="number" min={0} max={90} value={s.trialDays} onChange={(e) => setS({ ...s, trialDays: Number(e.target.value) })} /></Field>
          <div className="flex items-end pb-2"><Toggle checked={s.email} onChange={(v) => setS({ ...s, email: v })} label="Email it to the owner" description={firm.ownerEmail} /></div>
          {firm.founding && <p className="text-[13px] text-sub sm:col-span-2"><Sparkles size={13} className="mr-1 inline text-flame" aria-hidden />The founding discount is applied automatically.</p>}
          {m.error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{(m.error as Error).message}</p>}
        </div>
      )}
    </Modal>
  );
}

function RecordInvoice({ firmId, onClose, onDone }: { firmId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState({ amount: "", number: "", dueDate: "" });
  const m = useMutation({
    mutationFn: () => api(`/firms/${firmId}/invoices`, { method: "POST", body: { amount: Number(v.amount), number: v.number || undefined, dueDate: v.dueDate || undefined } }),
    onSuccess: () => { onDone(); toast("Invoice recorded"); onClose(); },
  });
  return (
    <Modal open onClose={onClose} title="Record an invoice" sub="For firms you bill outside Stripe. This only records it; nothing is sent."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()} disabled={!Number(v.amount)}>Record</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Amount (USD)" htmlFor="ra"><Input id="ra" type="number" min={0} step="0.01" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
        <Field label="Invoice number" htmlFor="rn"><Input id="rn" value={v.number} onChange={(e) => setV({ ...v, number: e.target.value })} /></Field>
        <Field label="Due date" htmlFor="rd"><Input id="rd" type="date" value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} /></Field>
      </div>
      {m.error && <p role="alert" className="mt-3 text-sm text-rose-600">{(m.error as Error).message}</p>}
    </Modal>
  );
}

/** Whether the firm exists in the client/attorney portal, with a retry when setup failed or wasn't configured. */
function PortalLink({ firm }: { firm: Firm }) {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const status = useQuery({ queryKey: ["portal-status"], queryFn: () => api<PortalStatus>("/firms/portal/status"), staleTime: 60_000 });
  const link = useMutation({
    mutationFn: () => api<Firm>(`/firms/${firm.id}/portal`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["firm", firm.id] }); qc.invalidateQueries({ queryKey: ["portal-status"] }); qc.invalidateQueries({ queryKey: ["overview"] }); toast("Set up in the portal"); },
    onError: (e: Error) => toast(e.message, "error"),
  });
  if (firm.tenantId) return null;
  const connected = status.data?.connected;
  return (
    <div className="mb-4"><Notice tone="warn">
      <span className="flex flex-wrap items-center gap-3">
        <span className="flex-1"><b>Not set up in the portal yet.</b> {firm.portalError ? `Last try failed: ${firm.portalError}` : connected ? "Create a workspace, then invite staff separately." : "The portal connection isn't configured on the server, so this firm exists only here."}</span>
        {connected && can("firms:write") && <Button size="sm" loading={link.isPending} onClick={() => link.mutate()}>Set up in portal</Button>}
      </span>
    </Notice></div>
  );
}
