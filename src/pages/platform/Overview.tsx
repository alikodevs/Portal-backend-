import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, Clock, AlertTriangle, Target, Sparkles, Settings2 } from "lucide-react";
import { api } from "@/lib/platform/api";
import { useMe } from "@/lib/platform/auth";
import { ago, daysUntil, money, monthLabel, pct, shortDate, titleCase } from "@/lib/platform/format";
import type { Overview as O } from "@/lib/platform/types";
import { Card, CardHeader, Empty, ErrorNote, Skeleton, Stat } from "@/components/platform/ui";

const STAGES: [string, string][] = [["NEW", "New"], ["CONTACTED", "Contacted"], ["DEMO_SCHEDULED", "Demo booked"], ["PILOT", "Pilot"], ["WON", "Won"]];

export default function Overview() {
  const me = useMe();
  const q = useQuery({ queryKey: ["overview"], queryFn: () => api<O>("/metrics/overview"), staleTime: 60_000, refetchInterval: 60_000 });
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Los_Angeles" }));
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  if (q.error) return <ErrorNote error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  const tickets = d?.support.urgent ?? d?.support.open ?? 0;
  const urgentOnly = d?.support.urgent != null;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-sub">{greet}, {me.name.split(" ")[0]}</p>
          <h1 className="text-[28px] font-extrabold tracking-[-0.03em]">Here's how Practice Portal is doing</h1>
        </div>
        {d && <p className="text-[13px] text-sub">Updated {ago(new Date(q.dataUpdatedAt))}</p>}
      </div>

      {!d ? <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[126px]" />)}</div> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat tone="dark" label="Monthly recurring revenue" value={money(d.mrr)}
            foot={d.mrrChange === null || Math.abs(d.mrrChange) < 0.0005 ? `${money(d.arr)} a year` : (
              <span className="flex items-center gap-1">
                {d.mrrChange >= 0 ? <ArrowUpRight size={14} className="text-sun" aria-hidden /> : <ArrowDownRight size={14} className="text-rose-300" aria-hidden />}
                <b className="text-white">{pct(Math.abs(d.mrrChange), 1)}</b> vs last month · {money(d.arr)} a year
              </span>)} />
          <Stat label="Paying firms" value={d.payingFirms} foot={<>{d.seats != null && `${d.seats} paid users · `}{money(d.arpa)} average per firm</>} />
          <Stat label="In trial or onboarding" value={(d.firms.TRIAL ?? 0) + (d.firms.ONBOARDING ?? 0)} foot={<>{d.trialsEnding.length === 1 ? '1 trial ends' : `${d.trialsEnding.length} trials end`} in the next 14 days</>} />
          {!d.founding ? <Stat label="Total firms" value={d.firms.total} foot={`${d.firms.ACTIVE ?? 0} active`} /> :
          <Stat label="Founding places left" value={<>{d.founding.remaining}<span className="text-lg text-sub"> / {d.founding.places}</span></>}
            foot={<div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream"><i className="block h-full rounded-full bg-gradient-to-r from-sun to-flame" style={{ width: `${Math.min(100, (d.founding.used / Math.max(1, d.founding.places)) * 100)}%` }} /></div>} />}
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <Card>
          <CardHeader title="Recurring revenue" sub={d?.series.length ? "Last 12 months, after founding discounts" : undefined} />
          {!d ? <Skeleton className="h-[260px]" /> : !d.series.length ? <Empty title="Revenue history is unavailable" text="Current monthly and annual totals are shown above." /> : (
            <div className="h-[260px]" role="img" aria-label={`Monthly recurring revenue chart, now ${money(d.mrr)}`}>
              <ResponsiveContainer>
                <AreaChart data={d.series.map((s) => ({ ...s, label: monthLabel(s.month), v: s.mrr / 100 }))} margin={{ left: 0, right: 8, top: 8 }}>
                  <defs>
                    <linearGradient id="mrrFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F36302" stopOpacity={0.28} /><stop offset="100%" stopColor="#F36302" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#EDE6DE" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#5B6380" }} />
                  <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 12, fill: "#5B6380" }} tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`} />
                  <Tooltip formatter={(v: number) => [money(v * 100), "MRR"]} contentStyle={{ borderRadius: 12, border: "1px solid #EDE6DE", fontSize: 13 }} />
                  <Area type="monotone" dataKey="v" stroke="#F36302" strokeWidth={2.5} fill="url(#mrrFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Revenue by plan" sub="Paying firms only" action={<Link to="/platform/billing" className="text-[13px] font-semibold text-flame hover:underline">Billing</Link>} />
          {!d ? <Skeleton className="h-[200px]" /> : d.planMix.length === 0 ? <Empty title="No paying firms yet" /> : (
            <div className="space-y-4">
              {[...d.planMix].sort((a, b) => b.mrr - a.mrr).map((p) => (
                <div key={p.plan}>
                  <div className="mb-1.5 flex items-baseline justify-between text-sm"><b>{p.plan}</b><span className="text-sub">{p.firms} firms · {p.seats != null && `${p.seats} users · `}<b className="text-ink">{money(p.mrr)}</b></span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-cream"><i className="block h-full rounded-full bg-navy" style={{ width: `${(p.mrr / Math.max(1, d.mrr)) * 100}%` }} /></div>
                </div>
              ))}
              <div className="grid grid-cols-3 gap-2 border-t border-line pt-4 text-center">
                {(["ACTIVE", "PAST_DUE", "CANCELLED"] as const).map((s) => (
                  <Link key={s} to={`/platform/firms?status=${s}`} className="rounded-xl p-2 hover:bg-cream"><p className="text-xl font-extrabold">{d.firms[s] ?? 0}</p><p className="text-[12px] text-sub">{titleCase(s === "CANCELLED" ? "Cancelled" : s)}</p></Link>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className={`mt-4 grid gap-4 ${d && !d.activity ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
        <Card>
          <CardHeader title="Needs attention" sub="Payments, trials and support" />
          {!d ? <Skeleton className="h-[220px]" /> : (
            <ul className="space-y-2.5">
              {(d.setup ?? []).map((g) => (
                <li key={g.key}><Link to={g.to} className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 hover:bg-amber-50">
                  <Settings2 size={17} className="flex-none text-amber-700" aria-hidden />
                  <span className="min-w-0 flex-1"><b className="block text-sm">{g.title}</b><span className="text-[12.5px] text-sub">{g.text}</span></span>
                </Link></li>
              ))}
              {d.overdue.invoices.map((i) => (
                <li key={i.id}><Link to={`/platform/firms/${i.firmId}`} className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50/60 px-3 py-2.5 hover:bg-rose-50">
                  <AlertTriangle size={17} className="flex-none text-rose-600" aria-hidden />
                  <span className="min-w-0 flex-1"><b className="block truncate text-sm">{i.firm?.name}</b><span className="text-[12.5px] text-sub">Overdue invoice{i.dueDate && ` · due ${shortDate(i.dueDate)}`}</span></span>
                  <b className="text-sm">{money(i.amountDue - (i.amountPaid ?? 0))}</b>
                </Link></li>
              ))}
              {d.trialsEnding.map((f) => {
                const n = daysUntil(f.trialEndsAt);
                return (
                  <li key={f.id}><Link to={`/platform/firms/${f.id}`} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 hover:bg-cream">
                    <Clock size={17} className="flex-none text-violet-600" aria-hidden />
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{f.name}</b><span className="text-[12.5px] text-sub">Trial ends {n !== null && n <= 0 ? "today" : `in ${n} days`}</span></span>
                  </Link></li>
                );
              })}
              {tickets > 0 && (
                <li><Link to={urgentOnly ? "/platform/support?priority=HIGH,URGENT" : "/platform/support"} className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5 hover:bg-amber-50">
                  <AlertTriangle size={17} className="flex-none text-amber-600" aria-hidden /><span className="flex-1 text-sm"><b>{tickets}</b> {urgentOnly ? "high-priority" : "open"} support {tickets === 1 ? "ticket" : "tickets"}</span>
                </Link></li>
              )}
              {!d.setup?.length && !d.overdue.invoices.length && !d.trialsEnding.length && !tickets && <Empty title="No items need attention" />}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Sales pipeline" sub={d ? `${d.leads.new30d} new ${d.leads.new30d === 1 ? "lead" : "leads"} in 30 days · ${d.leads.winRate === null ? "no closed leads yet" : `${pct(d.leads.winRate)} win rate (${d.leads.won ?? 0} won, ${d.leads.lost ?? 0} lost)`}` : " "} action={<Link to="/platform/leads" className="text-[13px] font-semibold text-flame hover:underline">Leads</Link>} />
          {!d ? <Skeleton className="h-[220px]" /> : (
            <>
              <div className="mb-4 grid grid-cols-5 gap-1.5">
                {STAGES.map(([k, l]) => {
                  const n = d.leads.byStage.find((s) => s.stage === k)?.n ?? 0;
                  return <Link key={k} to={`/platform/leads?view=list&stage=${k}`} className="rounded-xl bg-cream px-1 py-2.5 text-center hover:bg-peach"><p className="text-lg font-extrabold">{n}</p><p className="text-[11px] leading-tight text-sub">{l}</p></Link>;
                })}
              </div>
              <ul className="divide-y divide-line">
                {d.leads.newest.length === 0 && <Empty icon={<Target size={20} />} title="No new leads" text="Demo requests from the website land here." />}
                {d.leads.newest.map((l) => (
                  <li key={l.id}><Link to={`/platform/leads/${l.id}`} className="flex items-center gap-3 py-2.5 hover:text-flame">
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{l.firmName || l.fullName}</b><span className="text-[12.5px] text-sub">{[l.firmName && l.fullName, l.kind && titleCase(l.kind), l.firmSize].filter(Boolean).join(" · ")}</span></span>
                    <span className="text-[12px] text-sub">{ago(l.createdAt)}</span>
                  </Link></li>
                ))}
              </ul>
            </>
          )}
        </Card>

        {d?.activity && <Card>
          <CardHeader title="Recent activity" action={<Link to="/platform/audit" className="text-[13px] font-semibold text-flame hover:underline">Audit log</Link>} />
            <ol className="relative space-y-3.5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
              {d.activity.slice(0, 8).map((a) => (
                <li key={a.id} className="relative pl-5">
                  <i className="absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full border-2 border-white bg-flame" aria-hidden />
                  <p className="text-[13.5px] leading-snug">{a.summary}</p>
                  <p className="text-[12px] text-sub">{a.actorEmail ?? "Website"} · {ago(a.createdAt)}</p>
                </li>
              ))}
              {d.activity.length === 0 && <Empty icon={<Sparkles size={20} />} title="Nothing yet" />}
            </ol>
        </Card>}
      </div>
    </>
  );
}
