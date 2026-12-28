import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { api } from "@/lib/platform/api";
import { useCan } from "@/lib/platform/auth";
import { date, money } from "@/lib/platform/format";
import type { Invoice, Overview, Subscription } from "@/lib/platform/types";
import { Badge, Card, Empty, ErrorNote, PageHeader, SearchInput, Skeleton, Stat, StatusBadge, Table, Tabs, Td, Th, cx } from "@/components/platform/ui";

type Tab = "subscriptions" | "invoices";

export default function Billing() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) ?? "subscriptions";
  const ov = useQuery({ queryKey: ["overview"], queryFn: () => api<Overview>("/metrics/overview"), staleTime: 60_000, enabled: can("firms:read") });
  return (
    <>
      <PageHeader title="Billing" sub="Manage subscriptions and invoices. Stripe payment updates require a configured webhook." />
      {can("firms:read") && <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat tone="dark" label="Monthly recurring revenue" value={ov.data ? money(ov.data.mrr) : "—"} foot={ov.data && `${money(ov.data.arr)} a year`} />
        <Stat label="Paying firms" value={ov.data?.payingFirms ?? "—"} foot={ov.data?.seats != null && `${ov.data.seats} paid users`} />
        <Stat label="Average per firm" value={ov.data ? money(ov.data.arpa) : "—"} foot="Monthly, after discounts" />
        <Link to="/platform/billing?tab=invoices&status=OVERDUE"><Stat label="Overdue" value={<span className={cx(ov.data?.overdue.total ? "text-rose-600" : "")}>{ov.data ? money(ov.data.overdue.total) : "—"}</span>} foot={ov.data && `${ov.data.overdue.count ?? ov.data.overdue.invoices.length} overdue invoices`} /></Link>
      </div>}
      <Tabs<Tab> value={tab} onChange={(t) => setParams({ tab: t })} tabs={[{ key: "subscriptions", label: "Subscriptions" }, { key: "invoices", label: "Invoices" }]} />
      {tab === "subscriptions" ? <Subscriptions /> : <Invoices />}
    </>
  );
}

function Subscriptions() {
  const can = useCan();
  const state = useListState({ currentPeriodEnd: "Renewal", firm: "Firm", plan: "Plan", seats: "Seats", createdAt: "Start date", status: "Status" }, "asc");
  const status = state.params.get("status") ?? "";
  const q = usePagedList<Subscription>("subscriptions", "/billing/subscriptions", state, { status });
  const filters: [string, string][] = [["", "All"], ["ACTIVE", "Active"], ["TRIALING", "Trial"], ["PAST_DUE", "Past due"], ["PAUSED", "Paused"], ["CANCELED", "Cancelled"]];
  return (
    <Card pad={false}>
      <div className="flex flex-wrap gap-1 border-b border-line p-4">
        {filters.map(([k, l]) => <button key={k} onClick={() => state.change({ status: k })} className={cx("rounded-full px-3 py-1.5 text-[13px] font-semibold", status === k ? "bg-navy text-white" : "text-sub hover:bg-cream")}>{l}</button>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <SearchInput value={state.search} onChange={state.setSearch} placeholder="Search firm or plan" />
        <ListControls state={state} />
      </div>
      {q.error ? <div className="p-4"><ErrorNote error={q.error} /></div> : !q.data ? <div className="p-4"><Skeleton className="h-40" /></div> : q.data.items.length === 0 ? <Empty icon={<Receipt size={22} />} title="No subscriptions" /> : (
        <><Table>
          <thead><tr><Th>Firm</Th><Th>Plan</Th><Th className="text-right">Seats</Th><Th className="text-right">MRR</Th><Th>Status</Th><Th>Renews</Th><Th>Billed by</Th></tr></thead>
          <tbody>
            {q.data.items.map((s) => (
              <tr key={s.id} className="hover:bg-cream/60">
                <Td>{can("firms:read") ? <Link to={`/platform/firms/${s.firmId}`} className="font-semibold hover:text-flame">{s.firm?.name}</Link> : s.firm?.name}{s.discountPercent > 0 && <span className="ml-2"><Badge tone="orange">{s.discountPercent}% off</Badge></span>}</Td>
                <Td>{s.plan.name} <span className="text-sub">· {s.interval === "YEAR" ? "yearly" : "monthly"}</span></Td>
                <Td className="text-right tabular-nums">{s.seats}</Td>
                <Td className="text-right font-semibold tabular-nums">{s.mrr ? money(s.mrr) : "—"}</Td>
                <Td><StatusBadge status={s.status} />{s.cancelAtPeriodEnd && <span className="ml-1 text-[12px] text-rose-600">ends {date(s.currentPeriodEnd)}</span>}</Td>
                <Td className="text-sub">{date(s.currentPeriodEnd)}</Td>
                <Td className="text-sub">{s.stripeSubscriptionId ? "Stripe" : "By hand"}</Td>
              </tr>
            ))}
          </tbody>
        </Table><ListFooter state={state} total={q.data.total} /></>
      )}
    </Card>
  );
}

function Invoices() {
  const can = useCan();
  const state = useListState({ createdAt: "Issue date", dueDate: "Due date", amount: "Amount", number: "Invoice", firm: "Firm", paidAt: "Paid date" });
  const status = state.params.get("status") ?? "";
  const list = usePagedList<Invoice>("invoices", "/billing/invoices", state, { status });
  const filters: [string, string][] = [["", "All"], ["OPEN", "Open"], ["OVERDUE", "Overdue"], ["PAID", "Paid"], ["VOID", "Void"], ["UNCOLLECTIBLE", "Uncollectible"]];
  return (
    <Card pad={false}>
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <div className="flex flex-wrap gap-1">{filters.map(([k, l]) => <button key={k} onClick={() => state.change({ status: k })} className={cx("rounded-full px-3 py-1.5 text-[13px] font-semibold", status === k ? "bg-navy text-white" : "text-sub hover:bg-cream")}>{l}</button>)}</div>
        <SearchInput className="ml-auto w-full sm:w-64" value={state.search} onChange={state.setSearch} placeholder="Invoice number or firm" />
        <ListControls state={state} />
      </div>
      {list.error ? <div className="p-4"><ErrorNote error={list.error} /></div> : !list.data ? <div className="p-4"><Skeleton className="h-40" /></div> : list.data.items.length === 0 ? <Empty icon={<Receipt size={22} />} title="No invoices" /> : (
        <>
          <Table>
            <thead><tr><Th>Invoice</Th><Th>Firm</Th><Th>Date</Th><Th>Due</Th><Th className="text-right">Amount</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {list.data.items.map((i) => {
                const overdue = i.overdue ?? (i.status === "OPEN" && i.dueDate && new Date(i.dueDate) < new Date());
                return (
                  <tr key={i.id} className="hover:bg-cream/60">
                    <Td className="font-semibold">{i.number ?? i.id.slice(0, 8)}</Td>
                    <Td>{i.firm && can("firms:read") ? <Link to={`/platform/firms/${i.firm.id}`} className="hover:text-flame">{i.firm.name}</Link> : i.firm?.name}</Td>
                    <Td className="text-sub">{date(i.createdAt)}</Td>
                    <Td className={cx(overdue ? "font-semibold text-rose-600" : "text-sub")}>{date(i.dueDate)}</Td>
                    <Td className="text-right tabular-nums">{money(i.amountDue, true)}</Td>
                    <Td><StatusBadge status={i.status} overdue={!!overdue} /></Td>
                    <Td className="text-right">{i.hostedUrl && <a className="text-[13px] font-semibold text-flame hover:underline" href={i.hostedUrl} target="_blank" rel="noreferrer">View</a>}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <ListFooter state={state} total={list.data.total} />
        </>
      )}
    </Card>
  );
}
