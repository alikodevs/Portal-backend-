import { Fragment, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Check, ChevronDown, X, CalendarCheck, ClipboardList, FileSignature, PenLine, Upload, Route, Sparkles,
} from "lucide-react";
import { SYNC_EVENTS } from "@/lib/marketing/content";
import { capitalize, countWord, iconFor, usePractices, useSite } from "@/lib/marketing/site";
import { PATHS } from "@/lib/marketing/routes";
import { ButtonLink, Container, H2, Lede, cx } from "@/components/marketing/ui";
import { ClientCaseScreen, Dashboard, ScaledDashboard } from "@/components/marketing/mocks";

/* ---------- client phone, live events, firm dashboard ---------- */
const EVENT_ICON = { "calendar-check": CalendarCheck, "clipboard-list": ClipboardList, "file-signature": FileSignature, "pen-line": PenLine, upload: Upload, route: Route } as const;

export function SyncDuo() {
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[300px_270px_1fr]">
      <div className="flex flex-col items-center lg:items-start">
        <p className="mb-2 text-[12.5px] font-bold text-pp-navy">What your client sees</p>
        <ClientCaseScreen />
      </div>
      <div>
        <p className={"mb-3 text-center text-[12.5px] font-bold text-pp-navy"}>Kept in sync, automatically</p>
        <ul className="space-y-3">
          {SYNC_EVENTS.map((e) => {
            const I = EVENT_ICON[e.icon];
            const c = e.side === "client" ? "#10B981" : "#F36302";
            return (
              <li key={e.title} className={cx("flex items-center gap-2.5 rounded-[14px] bg-white px-3.5 py-2.5 text-[13.5px] font-semibold text-pp-ink shadow-pp-event", e.side === "client" ? "lg:mr-10" : "lg:ml-10")}>
                <span className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px]" style={{ background: `${c}1F` }}><I size={16} color={c} aria-hidden /></span>
                <span>{e.title}<small className="block text-[11.5px] font-medium text-pp-sub">{e.dir}</small></span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="min-w-0">
        <p className="mb-2 text-[12.5px] font-bold text-pp-navy">What your firm sees</p>
        <ScaledDashboard />
      </div>
    </div>
  );
}

/* ---------- both sides ---------- */
export function BothSides() {
  const { home } = useSite();
  const firm = home.firmItems;
  const client = home.clientItems;
  const list = (items: string[], cls: string, icon: string) => (
    <ul className="mt-6">{items.map((x) => (
      <li key={x} className={cx("flex items-center gap-3.5 border-t py-[15px] text-[16.5px]", cls)}><Check size={18} strokeWidth={2.5} className={icon} aria-hidden />{x}</li>))}</ul>
  );
  return (
    <section className="pt-20 md:pt-[120px]">
      <Container>
        <H2>Built for the people on both sides of the case.</H2>
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          <div className="rounded-pp-panel bg-pp-navy p-8 text-white md:p-[42px]">
            <p className="mb-2.5 text-[15px] font-semibold opacity-75">For your firm</p>
            <h3 className="text-[26px] font-extrabold tracking-tight md:text-[30px]">{home.firmTitle}</h3>
            {list(firm, "border-white/15", "flex-none text-pp-amber")}
          </div>
          <div className="rounded-pp-panel bg-pp-peach p-8 md:p-[42px]">
            <p className="mb-2.5 text-[15px] font-semibold opacity-75">For your clients</p>
            <h3 className="text-[26px] font-extrabold tracking-tight md:text-[30px]">{home.clientTitle}</h3>
            {list(client, "border-[#F3DCC7]", "flex-none text-pp-flame")}
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ---------- five-step matter flow ---------- */
export function MatterFlow() {
  const { flow } = useSite();
  return (
    <section className="pt-20 md:pt-[120px]">
      <Container>
        <H2>From first call to closed file, without changing tools.</H2>
        <Lede>One flow for every matter. Nothing gets re-typed, and nothing falls between email and a spreadsheet.</Lede>
        <ol className={cx("mt-14 grid gap-4 sm:grid-cols-2", flow.length >= 5 ? "lg:grid-cols-5" : flow.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
          {flow.map(({ title: t, text: d }, i) => (
            <li key={t} className="rounded-pp-card border border-pp-line bg-pp-cream p-6">
              <span className="pp-grad-text block text-[46px] font-extrabold leading-none tracking-tight" aria-hidden>{i + 1}</span>
              <h3 className="mb-2 mt-4 text-lg font-bold">{t}</h3>
              <p className="text-[14.5px] leading-relaxed text-pp-sub">{d}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/* ---------- practice tabs on the product board ---------- */
export function PracticeShowcase({ title = "Every practice moves differently. Now your software does too.", lede, band = true }: { title?: string; lede?: string; band?: boolean }) {
  const practices = usePractices();
  lede ??= `Pick a practice area and the board, stages and intake change with it. All ${countWord(practices.length)} come with every plan.`;
  const [picked, setActive] = useState(0);
  const active = Math.min(picked, practices.length - 1);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const onKey = (e: KeyboardEvent) => {
    const n = practices.length;
    const next = e.key === "ArrowRight" ? (active + 1) % n : e.key === "ArrowLeft" ? (active - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };
  const p = practices[active];
  return (
    <section className={band ? "mt-20 border-y border-pp-line bg-pp-cream py-20 md:mt-[120px] md:py-[110px]" : "pt-20 md:pt-[110px]"}>
      <Container>
        <H2>{title}</H2>
        <Lede>{lede}</Lede>
        <div role="tablist" aria-label="Practice areas" className="mb-4 mt-10 flex gap-1.5 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible" onKeyDown={onKey}>
          {practices.map((x, i) => {
            const I = iconFor(x.icon);
            const on = i === active;
            return (
              <button key={x.slug} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`${id}-t${i}`} aria-selected={on} aria-controls={`${id}-panel`} tabIndex={on ? 0 : -1}
                onClick={() => setActive(i)}
                className={cx("flex flex-none items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-2.5 text-[14px] font-bold transition",
                  on ? "border-pp-navy bg-pp-navy text-white" : "border-[#EADFD3] bg-white text-pp-sub hover:text-pp-ink")}>
                <I size={15} aria-hidden />{x.name}
              </button>
            );
          })}
        </div>
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-t${active}`} className="rounded-pp-panel border border-pp-line bg-white p-3 md:p-5">
          <div key={p.slug} className="animate-pp-fade"><Dashboard practice={p} /></div>
        </div>
        <div className="mt-4 flex flex-col justify-between gap-1 text-sm text-pp-sub md:flex-row">
          <span>{p.name} stages: {p.stages.join(", ")}.</span>
          <Link to={PATHS.practice(p.slug)} className="font-bold text-pp-flame hover:underline">See {p.name.toLowerCase()} in detail</Link>
        </div>
      </Container>
    </section>
  );
}

/* ---------- eight practice tiles ---------- */
export function PracticeTiles({ title, lede = "Stages, intake questions and document checklists for each practice, ready on day one and easy to change." }: { title?: string; lede?: string }) {
  const practices = usePractices();
  title ??= `${capitalize(countWord(practices.length))} practice areas. Each with its own playbook.`;
  return (
    <section className="pt-20 md:pt-[110px]">
      <Container>
        <H2>{title}</H2>
        <Lede>{lede}</Lede>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {practices.map((p) => {
            const I = iconFor(p.icon);
            return (
              <Link key={p.slug} to={PATHS.practice(p.slug)} className="group rounded-pp-card border border-pp-line bg-pp-cream p-6 transition hover:border-[#E8DED3] hover:bg-white">
                <span className="grid h-[50px] w-[50px] place-items-center rounded-[15px]" style={{ background: `${p.color}1F` }}><I size={24} color={p.color} aria-hidden /></span>
                <h3 className="mb-3 mt-[18px] text-[19px] font-bold tracking-tight group-hover:text-pp-flame">{p.name}</h3>
                <ul className="space-y-1.5">{p.stages.slice(0, 4).map((s) => (
                  <li key={s} className="flex items-center gap-2 text-[13.5px] text-pp-sub"><i className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: p.color }} />{s}</li>))}</ul>
              </Link>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

/* ---------- five tools out ---------- */
export function FiveTools() {
  const olds = ["A scheduling link", "Intake forms by email", "Practice software", "File-sharing folders", "A separate billing tool"];
  const news = ["Booking with payment", "Intake by practice area", "Case boards", "Document requests", "Invoices and payments"];
  return (
    <section className="pt-20 md:pt-[120px]">
      <Container>
        <H2>Five tools out. One portal in.</H2>
        <Lede>Most small firms stitch their week together from five tools that don't talk to each other.</Lede>
        <div className="mt-14 grid items-center gap-5 md:grid-cols-[1fr_84px_1fr]">
          <div className="rounded-pp-panel border-[1.5px] border-pp-line bg-white p-8 md:p-[38px]">
            <h3 className="mb-3 text-[15px] font-bold text-pp-sub">What most firms juggle today</h3>
            <ul>{olds.map((x) => (
              <li key={x} className="flex items-center gap-3 border-t border-pp-line py-[13px] text-[17px] text-[#8C93A8] line-through decoration-[#D5CBC0]">
                <X size={18} className="flex-none text-[#D5CBC0]" aria-hidden /><span><span className="sr-only">Replaced: </span>{x}</span></li>))}</ul>
          </div>
          <div className="grid place-items-center"><span className="pp-cta-bg grid h-[54px] w-[54px] rotate-90 place-items-center rounded-full shadow-pp-cta md:rotate-0"><ArrowRight size={22} className="text-white" aria-hidden /></span></div>
          <div className="rounded-pp-panel bg-pp-navy p-8 text-white md:p-[38px]">
            <h3 className="mb-3 text-[15px] font-bold text-pp-mist">With Practice Portal</h3>
            <ul>{news.map((x) => (
              <li key={x} className="flex items-center gap-3 border-t border-white/15 py-[13px] text-[17px]"><Check size={18} strokeWidth={2.5} className="flex-none text-pp-amber" aria-hidden />{x}</li>))}</ul>
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ---------- live in two weeks ---------- */
export function SetupTimeline() {
  const { setup } = useSite();
  return (
    <section className="pt-20 md:pt-[120px]">
      <Container>
        <H2>Live in two weeks, with our help.</H2>
        <Lede>A Seattle team sets you up, moves your data and trains your people.</Lede>
        <ol className="pp-setup relative mt-14 grid gap-10 md:gap-0" style={{ ["--cols" as string]: setup.length }}>
          <span aria-hidden className="pp-cta-bg absolute left-7 right-7 top-[27px] hidden h-[3px] md:block" />
          {setup.map(({ when, title: t, text: d }, i) => (
            <li key={t} className="relative md:pr-7">
              <span aria-hidden className="grid h-14 w-14 place-items-center rounded-full border-[5px] border-white bg-pp-navy text-xl font-extrabold text-white">{i + 1}</span>
              <p className="mt-[18px] text-[13.5px] font-bold text-pp-flame">{when}</p>
              <h3 className="mb-2 mt-1.5 text-xl font-bold tracking-tight">{t}</h3>
              <p className="text-[15px] leading-relaxed text-pp-sub">{d}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

/* ---------- security panel ---------- */
export function SecurityPanel() {
  const points = useSite().security.slice(0, 4);
  return (
    <section className="pt-20 md:pt-[130px]">
      <Container>
        <div className="grid items-center gap-10 rounded-[36px] bg-pp-navy p-8 text-white md:p-14 lg:grid-cols-[1.1fr_2fr] lg:gap-12">
          <div>
            <h2 className="pp-display text-[36px] md:text-[44px]">Confidential by design.</h2>
            <p className="mt-3.5 text-[16.5px] leading-relaxed text-pp-mist">Built for work protected by attorney–client privilege.</p>
            <Link to={PATHS.security} className="mt-5 inline-block font-bold text-pp-amber hover:underline">How we protect client data</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {points.map(({ icon, title, text }) => { const I = iconFor(icon); return (
              <div key={title} className="flex gap-3.5 rounded-[20px] border border-pp-steel bg-pp-card p-5">
                <span className="pp-cta-bg grid h-10 w-10 flex-none place-items-center rounded-xl"><I size={19} className="text-white" aria-hidden /></span>
                <span><b className="block">{title}</b><span className="mt-1 block text-sm leading-snug text-pp-mist">{text}</span></span>
              </div>
            ); })}
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ---------- pricing ---------- */
export function PricingCards({ showToggle = true }: { showToggle?: boolean }) {
  const { plans, founding, site } = useSite();
  const [yearly, setYearly] = useState(true);
  const save = Math.round(Math.max(0, ...plans.map((p) => (p.monthly ? 1 - p.yearly / p.monthly : 0))) * 100);
  return (
    <>
      {showToggle && (
        <div className="mt-8 inline-flex rounded-full bg-white p-1.5 text-[14.5px] font-bold shadow-sm" role="group" aria-label="Billing period">
          {[true, false].map((y) => (
            <button key={String(y)} onClick={() => setYearly(y)} aria-pressed={yearly === y}
              className={cx("rounded-full px-[18px] py-2.5 transition", yearly === y ? "bg-pp-navy text-white" : "text-pp-sub")}>
              {y ? (save ? `Yearly, save up to ${save}%` : "Yearly") : "Monthly"}
            </button>
          ))}
        </div>
      )}
      <div className={cx("mt-12 grid items-start gap-5", plans.length >= 3 ? "md:grid-cols-3" : plans.length === 2 ? "md:grid-cols-2" : "mx-auto max-w-md")}>
        {plans.map((p) => {
          const hi = p.highlight;
          const soon = p.soon;
          return (
            <div key={p.name} className={cx("relative rounded-[30px] p-8", hi ? "bg-pp-navy text-white shadow-pp-float md:-translate-y-3.5" : "bg-white")}>
              {hi && <span className="absolute right-6 top-6 rounded-full bg-pp-amber/20 px-3 py-1.5 text-xs font-extrabold text-pp-amber">Most firms</span>}
              {soon && <span className="absolute right-6 top-6 rounded-full bg-[#EEF0F5] px-3 py-1.5 text-xs font-extrabold text-pp-sub">Coming soon</span>}
              <h3 className="text-[22px] font-extrabold">{p.name}</h3>
              <p className={cx("text-[14.5px]", hi ? "text-pp-mist" : "text-pp-sub")}>{p.who}</p>
              <p className={cx("mt-4 text-[64px] font-extrabold leading-none tracking-[-0.05em] md:text-[76px]", hi && "pp-grad-text")}>${yearly ? p.yearly : p.monthly}</p>
              <p className={cx("mb-6 mt-2 text-sm", hi ? "text-pp-mist" : "text-pp-sub")}>
                per user a month, {yearly ? `billed yearly · $${p.monthly} monthly` : `billed monthly · $${p.yearly} yearly`}
              </p>
              <ButtonLink to={soon ? `${PATHS.demo}?plan=${p.code}-waitlist` : `${PATHS.demo}?plan=${p.code}`} variant={hi ? "orange" : "peach"} className="w-full">
                {soon ? "Join the waitlist" : `Start with ${p.name}`}
              </ButtonLink>
              <ul className="mt-6 space-y-3">{p.features.map((f) => (
                <li key={f} className="flex items-center gap-2.5 text-[15px]"><Check size={16} strokeWidth={2.5} className={cx("flex-none", hi ? "text-pp-amber" : "text-pp-flame")} aria-hidden />{f}</li>))}</ul>
            </div>
          );
        })}
      </div>
      {founding.enabled && founding.remaining > 0 && (
        <p className="mt-8 flex flex-wrap items-center justify-center gap-2 text-center text-[15px]">
          <Sparkles size={18} className="text-pp-flame" aria-hidden /><b>Founding firms in {site.city.split(",")[0]}:</b>
          <span className="text-pp-sub">{founding.line} {founding.remaining} of {founding.places} places left.</span>
        </p>
      )}
    </>
  );
}

export function CompareTable() {
  const { compare, plans } = useSite();
  const names = [0, 1, 2].map((i) => plans[i]?.name ?? "");
  const hiIdx = Math.max(0, plans.slice(0, 3).findIndex((p) => p.highlight));
  const cell = (v: string) => (v === "✓" ? <Check size={18} strokeWidth={2.5} className="mx-auto text-pp-flame" aria-label="Included" /> : v === "—" ? <span className="text-[#C9C2B8]" aria-label="Not included">—</span> : v);
  return (
    <div className="mt-10 overflow-x-auto rounded-pp-card border border-pp-line bg-white px-2 md:px-5">
      <table className="w-full min-w-[640px] border-collapse text-[15px]">
        <caption className="sr-only">Plan comparison</caption>
        <thead><tr className="border-b-2 border-pp-line text-left text-sm">
          <th className="w-[34%] p-4"><span className="sr-only">Feature</span></th>
          {names.map((n, i) => <th key={i} scope="col" className={cx("p-4 text-center", i === hiIdx && "bg-pp-flame/5")}>{n}</th>)}
        </tr></thead>
        <tbody>
          {compare.map((g) => (
            <Fragment key={g.group}>
              <tr><th colSpan={4} scope="colgroup" className="bg-pp-cream px-4 py-3 text-left text-[13.5px] font-bold text-pp-sub">{g.group}</th></tr>
              {g.rows.map(([a, b, c, d]) => (
                <tr key={a} className="border-b border-pp-line">
                  <th scope="row" className="p-4 text-left font-medium">{a}</th>
                  {[b, c, d].map((v, i) => <td key={i} className={cx("p-4 text-center", i === hiIdx && "bg-pp-flame/5 font-bold")}>{cell(v)}</td>)}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- FAQ accordion ---------- */
export function Faq({ items }: { items: readonly (readonly [string, string])[] }) {
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();
  return (
    <div className="mt-10 grid gap-x-14 md:grid-cols-2">
      {items.map(([q, a], i) => (
        <div key={q} className="border-t-[1.5px] border-pp-line">
          <h3>
            <button className="flex w-full items-center justify-between gap-5 py-5 text-left text-[17px] font-bold" aria-expanded={open === i} aria-controls={`${id}-${i}`} onClick={() => setOpen(open === i ? null : i)}>
              {q}<ChevronDown size={20} className={cx("flex-none text-pp-sub transition", open === i && "rotate-180")} aria-hidden />
            </button>
          </h3>
          <div id={`${id}-${i}`} hidden={open !== i} className="pb-5 text-[15px] leading-relaxed text-pp-sub">{a}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------- orange closing band ---------- */
export function OrangeBand({ title, text, primary, secondary, flush }: { title: ReactNode; text: ReactNode; primary: [string, string]; secondary?: [string, string]; flush?: boolean }) {
  return (
    <section className={cx("pp-orange-bg px-5 py-20 text-center text-pp-navy md:py-[100px]", !flush && "mt-20 md:mt-[120px]")}>
      <h2 className="pp-display mx-auto max-w-[980px] text-[40px] md:text-[60px] lg:text-[72px]">{title}</h2>
      <p className="mx-auto mb-8 mt-5 max-w-[760px] text-[17px] font-medium text-pp-brown md:text-[19px]">{text}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink to={primary[1]}>{primary[0]}</ButtonLink>
        {secondary && <ButtonLink to={secondary[1]} variant="glass">{secondary[0]}</ButtonLink>}
      </div>
    </section>
  );
}

/** Rounded orange call-to-action card used near the bottom of inner pages. */
export function CtaCard({ title, text, cta }: { title: string; text: string; cta: [string, string] }) {
  return (
    <Container className="pt-20 md:pt-[110px]">
      <div className="pp-orange-bg flex flex-col items-start justify-between gap-6 rounded-[34px] p-8 text-pp-navy md:flex-row md:items-center md:p-14">
        <div><h2 className="pp-display text-[32px] md:text-[40px]">{title}</h2><p className="mt-3 text-[16.5px] font-medium text-pp-brown">{text}</p></div>
        <ButtonLink to={cta[1]}>{cta[0]}</ButtonLink>
      </div>
    </Container>
  );
}

/** Text on one side, product visual on the other. */
export function FeatureRow({ id, title, text, bullets, visual, reverse }: { id?: string; title: string; text: string; bullets: string[]; visual: ReactNode; reverse?: boolean }) {
  return (
    <Container className="pt-20 md:pt-[100px]">
      <div id={id} className="grid scroll-mt-28 items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div className={cx(reverse && "lg:order-2")}>
          <h3 className="pp-display text-[30px] md:text-[40px]">{title}</h3>
          <p className="mt-4 max-w-[520px] text-[17.5px] leading-relaxed text-pp-sub">{text}</p>
          <ul className="mt-6 space-y-3">{bullets.map((b) => (
            <li key={b} className="flex items-start gap-3 text-base"><Check size={18} strokeWidth={2.5} className="mt-0.5 flex-none text-pp-flame" aria-hidden />{b}</li>))}</ul>
        </div>
        <div className={cx("flex justify-center", reverse && "lg:order-1")}>{visual}</div>
      </div>
    </Container>
  );
}
