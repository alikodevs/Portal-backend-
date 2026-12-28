/**
 * Product illustrations built from real UI, not screenshots. Data is sample
 * data for marketing only. Marked aria-hidden where purely decorative, with a
 * text label on the wrapper so screen readers get the point in one line.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard, FolderKanban, CalendarDays, Users, FileText, Receipt, MessageSquare, Plus, Clock, Lock,
  Check, Upload, Video, Signal, Wifi, BatteryFull,
} from "lucide-react";
import iconOrange from "@/assets/brand/icon-orange.png";
import { SAMPLE_BOARD, type Practice } from "@/lib/marketing/content";
import { usePractices } from "@/lib/marketing/site";
import { cx } from "@/components/marketing/ui";

const FIRST = ["Daniel Haile", "Marta Tesfaye", "Luis Ortega", "Amina Yusuf", "Chen Wei", "Rahel Bekele", "Omar Farah", "Grace Kim"];

function boardFor(p: Practice) {
  const sample = SAMPLE_BOARD[p.slug];
  if (sample) return sample;
  // Illustrative matters for practices without a hand-written sample.
  return FIRST.slice(0, 6).map((name, i) => ({
    name,
    type: p.cases[i % p.cases.length],
    due: ["Dec 4", "Dec 9", "Dec 11", "Dec 15", "Jan 6", "Done"][i],
    initials: name.split(" ").map((x) => x[0]).join(""),
    stage: Math.min(p.stages.length - 1, [0, 1, 1, 2, 3, 4][i]),
  }));
}

/** The firm dashboard, on any practice's board. */
export function Dashboard({ practice: chosen, className }: { practice?: Practice; className?: string }) {
  const practices = usePractices();
  const practice = chosen ?? practices[0];
  const nav = [[LayoutDashboard, "Dashboard"], [FolderKanban, "Matters"], [CalendarDays, "Calendar"], [Users, "Clients"], [FileText, "Documents"], [Receipt, "Billing"], [MessageSquare, "Messages"]] as const;
  const board = boardFor(practice);
  const kpis = [["New inquiries", "6", "+2 today"], ["Consults this week", "14", "3 today"], ["Open matters", "48", "8 practice areas"], ["Unbilled time", "$12,480", "this month"]];
  return (
    <div role="img" aria-label={`Practice Portal firm dashboard showing the ${practice.name} board with its stages and sample matters`}
      className={cx("overflow-hidden rounded-[14px] border border-[#ECE7E1] bg-white text-left text-pp-ink shadow-pp-float", className)}>
      <div aria-hidden className="flex h-[34px] items-center gap-3.5 border-b border-[#ECE7E1] px-3.5">
        <div className="flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="h-[9px] w-[9px] rounded-full bg-[#ECE7E1]" />)}</div>
        <div className="flex items-center gap-1.5 rounded-md bg-[#F6F2EE] px-2.5 py-1 text-[11px] text-pp-sub"><Lock size={11} />practiceportal.alikohub.com/app/matters</div>
      </div>
      <div aria-hidden className="flex min-h-[420px]">
        <div className="hidden w-[178px] flex-none border-r border-[#ECE7E1] p-3 md:block">
          <img src={iconOrange} alt="" className="mb-4 h-7 w-7" />
          {nav.map(([I, n]) => (
            <div key={n} className={cx("mb-0.5 flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px]", n === "Matters" ? "bg-[#F6F2EE] font-bold text-pp-navy" : "text-pp-sub")}>
              <I size={15} />{n}
            </div>
          ))}
          <p className="mb-1.5 mt-4 px-2 text-[10.5px] font-bold text-pp-sub">Practice areas</p>
          {practices.slice(0, 6).map((p) => (
            <div key={p.slug} className={cx("flex items-center gap-2 px-2 py-1 text-[12px]", p.slug === practice.slug ? "font-bold text-pp-ink" : "text-pp-sub")}>
              <i className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />{p.name}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1 bg-[#FBFAF8] p-4">
          <div className="flex items-center justify-between">
            <div><small className="text-[11px] text-pp-sub">{practice.name} board</small><h4 className="text-[17px] font-extrabold tracking-tight">Good morning, Selam</h4></div>
            <span className="flex items-center gap-1 rounded-lg bg-pp-navy px-2.5 py-1.5 text-[11.5px] font-bold text-white"><Plus size={13} />New matter</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {kpis.map(([a, b, c]) => (
              <div key={a} className="rounded-xl border border-[#ECE7E1] bg-white p-2.5">
                <span className="block text-[10.5px] text-pp-sub">{a}</span><b className="block text-[18px] font-extrabold">{b}</b><small className="text-[10px] text-pp-sub">{c}</small>
              </div>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto">
            <div className="grid min-w-[640px] gap-2.5" style={{ gridTemplateColumns: `repeat(${Math.min(practice.stages.length, 6)}, minmax(0,1fr))` }}>
              {practice.stages.slice(0, 6).map((stage, si) => {
                const cards = board.filter((m) => m.stage === si);
                return (
                  <div key={stage} className="min-h-[170px] rounded-xl bg-[#F6F2EE] p-2">
                    <div className="mb-2 flex items-center justify-between px-1 text-[11.5px]"><b>{stage}</b><span className="rounded-full bg-white px-1.5 text-[10px] text-pp-sub">{cards.length}</span></div>
                    {cards.map((m) => (
                      <div key={m.name} className="mb-2 rounded-lg border border-[#ECE7E1] bg-white p-2">
                        <div className="flex items-start justify-between gap-1"><b className="text-[11.5px] leading-tight">{m.name}</b>
                          <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-pp-navy text-[8.5px] font-bold text-white">{m.initials}</span></div>
                        <span className="block text-[10.5px] text-pp-sub">{m.type}</span>
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-pp-sub"><Clock size={10} />{m.due}</div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The dashboard drawn at a fixed 880 px and scaled to fit its column, so it never gets squeezed. */
export function ScaledDashboard({ practice, width = 880 }: { practice?: Practice; width?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.7);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const s = Math.min(1, el.clientWidth / width);
      setScale(s);
      setH((inner.current?.offsetHeight ?? 0) * s);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} className="w-full" style={{ height: h || undefined }}>
      <div ref={inner} style={{ width, transform: `scale(${scale})`, transformOrigin: "top left" }}><Dashboard practice={practice} /></div>
    </div>
  );
}

/** iPhone-style frame for client screens. */
export function PhoneFrame({ children, label, className }: { children: ReactNode; label: string; className?: string }) {
  return (
    <div role="img" aria-label={label} className={cx("w-[290px] flex-none rounded-[46px] bg-pp-navy p-[9px] text-left shadow-pp-float", className)}>
      <div aria-hidden className="relative h-[590px] overflow-hidden rounded-[38px] bg-[#FFF8F2] px-3.5 pt-3 text-pp-ink">
        <div className="flex items-center justify-between px-2 text-[11px] font-bold">
          <span>9:41</span><span className="h-[22px] w-[86px] rounded-full bg-pp-navy" /><span className="flex gap-1"><Signal size={11} /><Wifi size={11} /><BatteryFull size={12} /></span>
        </div>
        <div className="pt-4">{children}</div>
      </div>
    </div>
  );
}

const PhHead = ({ small, title }: { small: string; title: string }) => (
  <div className="mb-3 flex items-center gap-2.5"><img src={iconOrange} alt="" className="h-8 w-8" /><div><small className="block text-[10.5px] text-pp-sub">{small}</small><b className="text-[13px]">{title}</b></div></div>
);
const PhCard = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cx("mb-2.5 rounded-2xl border border-[#F0E4D8] bg-white px-3 py-2.5", className)}>{children}</div>
);

export function ClientCaseScreen() {
  const steps: [string, string, "done" | "now" | ""][] = [["Consultation", "Nov 18", "done"], ["Intake complete", "Nov 20", "done"], ["Forms prepared", "In progress", "now"], ["Filed with USCIS", "", ""], ["Decision", "", ""]];
  return (
    <PhoneFrame label="Client portal on a phone: next step, case progress and a message from the attorney">
      <PhHead small="Hi, Daniel" title="Family petition (I-130)" />
      <div className="pp-cta-bg mb-2.5 rounded-2xl p-3 text-white">
        <small className="text-[10px] opacity-90">Your next step</small><b className="block text-[13.5px]">Upload your birth certificate</b>
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-[10px] bg-pp-navy px-3 py-2 text-[11.5px] font-bold"><Upload size={12} />Upload document</span>
      </div>
      <PhCard>
        <p className="mb-2 text-[11.5px] font-bold">Case progress</p>
        {steps.map(([a, b, s]) => (
          <div key={a} className="mb-1.5 flex items-start gap-2">
            <span className={cx("mt-px grid h-4 w-4 flex-none place-items-center rounded-full border-2", s === "done" ? "border-emerald-500 bg-emerald-500" : s === "now" ? "border-pp-flame ring-[3px] ring-pp-flame/20" : "border-[#F0E4D8]")}>
              {s === "done" && <Check size={9} strokeWidth={3.5} className="text-white" />}
            </span>
            <span><b className="block text-[11.5px] font-semibold">{a}</b>{b && <small className="text-[10px] text-pp-sub">{b}</small>}</span>
          </div>
        ))}
      </PhCard>
      <PhCard>
        <div className="flex gap-2"><span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-pp-flame text-[9px] font-bold text-white">SA</span>
          <span><b className="block text-[11px]">Selam Abebe, attorney</b><small className="text-[10.5px] leading-snug text-pp-sub">Forms are ready for your review. I'll call Thursday.</small></span></div>
      </PhCard>
    </PhoneFrame>
  );
}

export function BookingScreen() {
  const practices = usePractices();
  const days = [["Tue", "2"], ["Wed", "3"], ["Thu", "4"], ["Fri", "5"], ["Mon", "8"]];
  return (
    <PhoneFrame label="Client booking on a phone: choose a practice area, a day and a time, then pay the consultation fee">
      <PhHead small="Book a consultation" title="Law Office of Selam Abebe" />
      <PhCard>
        <p className="mb-2 text-[11.5px] font-bold">What do you need help with?</p>
        <div className="flex flex-wrap gap-1.5">{practices.slice(0, 6).map((p, i) => (
          <span key={p.slug} className={cx("rounded-full border px-2.5 py-1 text-[10.5px]", i === 0 ? "border-pp-navy bg-pp-navy text-white" : "border-[#F0E4D8]")}>{p.name}</span>))}</div>
      </PhCard>
      <PhCard>
        <p className="mb-2 text-[11.5px] font-bold">Pick a time · Pacific</p>
        <div className="mb-2 flex gap-1.5">{days.map(([d, n], i) => (
          <div key={d} className={cx("flex-1 rounded-[10px] border py-1 text-center", i === 2 ? "border-pp-navy bg-pp-navy text-white" : "border-[#F0E4D8]")}>
            <small className="block text-[9.5px] opacity-70">{d}</small><b className="text-[12px]">{n}</b></div>))}</div>
        <div className="grid grid-cols-3 gap-1.5">{["9:00", "10:30", "1:00", "2:30", "4:00", "4:30"].map((t) => (
          <span key={t} className={cx("rounded-[9px] border py-1.5 text-center text-[11px]", t === "10:30" ? "border-pp-flame bg-pp-peach font-bold text-pp-flame" : "border-[#F0E4D8]")}>{t}</span>))}</div>
      </PhCard>
      <PhCard className="flex items-center justify-between">
        <span><small className="block text-[10px] text-pp-sub">Video consultation, 45 min</small><b className="text-[17px]">$150</b></span>
        <span className="rounded-[10px] bg-pp-navy px-3 py-2 text-[11.5px] font-bold text-white">Continue</span>
      </PhCard>
    </PhoneFrame>
  );
}

export function IntakeScreen() {
  const q = [["When did you enter the US?", "March 2019"], ["Current status", "F-1 student"], ["Relationship to petitioner", "Spouse, US citizen"]];
  return (
    <PhoneFrame label="Immigration intake form on a phone with practice-specific questions and a document upload">
      <PhHead small="Step 2 of 3" title="Immigration intake" />
      <div className="mx-0.5 mb-3 h-[5px] rounded-full bg-[#F0E4D8]"><i className="block h-full w-2/3 rounded-full bg-pp-flame" /></div>
      <PhCard>
        {q.map(([a, b]) => (
          <div key={a} className="mb-2.5"><small className="mb-1 block text-[10.5px] text-pp-sub">{a}</small>
            <div className="rounded-[10px] border-[1.5px] border-[#F0E4D8] px-2.5 py-2 text-[12px]">{b}</div></div>
        ))}
        <small className="mb-1.5 block text-[10.5px] text-pp-sub">Upload passport photo page</small>
        <div className="rounded-[10px] border-[1.5px] border-dashed border-[#D9CCBE] p-3 text-center text-[11px] text-pp-sub">Tap to upload or take a photo</div>
      </PhCard>
      <div className="rounded-[10px] bg-pp-navy py-2.5 text-center text-[12px] font-bold text-white">Save and continue</div>
    </PhoneFrame>
  );
}

const Panel = ({ children, label, className }: { children: ReactNode; label: string; className?: string }) => (
  <div role="img" aria-label={label} className={cx("w-full max-w-[560px] rounded-[22px] border border-pp-line bg-white p-5 text-left text-pp-ink shadow-pp-card", className)}>
    <div aria-hidden>{children}</div>
  </div>
);
const Badge = ({ children, color }: { children: ReactNode; color: string }) => (
  <span className="whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ color, background: `${color}14` }}>{children}</span>
);

export function DocsPanel() {
  const rows = [["Passport photo page.pdf", "Uploaded by Daniel · Nov 21", "Approved", "#059669"], ["Birth certificate.jpg", "Requested Nov 22", "Waiting", "#D97706"],
    ["Marriage certificate.pdf", "Uploaded by Daniel · Nov 20", "Approved", "#059669"], ["I-130 draft v2.pdf", "Shared by Selam · Nov 24", "Client review", "#4F46E5"]];
  return (
    <Panel label="Documents for a matter: approved, waiting and client-review files, with a request document button">
      <div className="mb-2 flex items-center justify-between"><b>Documents · Daniel Haile</b><span className="rounded-[9px] bg-pp-navy px-3 py-1.5 text-[12.5px] font-bold text-white">Request document</span></div>
      {rows.map(([a, b, s, c]) => (
        <div key={a} className="flex items-center gap-3 border-t border-[#EEF1F6] py-3">
          <FileText size={20} className="flex-none text-pp-flame" /><div className="min-w-0 flex-1"><b className="block truncate text-sm">{a}</b><span className="text-xs text-pp-sub">{b}</span></div><Badge color={c}>{s}</Badge>
        </div>
      ))}
    </Panel>
  );
}

export function InvoicePanel() {
  const lines = [["Consultation, Nov 18", "$150.00"], ["Form preparation, I-130", "$900.00"], ["Filing fee (USCIS), passed through", "$675.00"]];
  return (
    <Panel label="Invoice for a matter, paid online, with card, bank transfer and trust account options" className="max-w-[500px]">
      <div className="flex justify-between"><div><small className="text-xs text-pp-sub">Invoice INV-1042</small><b className="block text-lg">Daniel Haile</b></div><Badge color="#059669">Paid Nov 25</Badge></div>
      <div className="mt-3">{lines.map(([a, b]) => <div key={a} className="flex justify-between border-t border-[#EEF1F6] py-2.5 text-sm"><span>{a}</span><b>{b}</b></div>)}</div>
      <div className="flex justify-between border-t-2 border-pp-ink pt-3"><b>Total</b><b>$1,725.00</b></div>
      <div className="mt-4 flex flex-wrap gap-2">{["Card", "Bank transfer (ACH)", "Trust account"].map((x) => <span key={x} className="rounded-lg border border-[#E1E6F0] px-2.5 py-1.5 text-xs">{x}</span>)}</div>
    </Panel>
  );
}

export function MessagesPanel() {
  const m: [string, string, string, boolean][] = [["SA", "Selam Abebe", "Hi Daniel, the forms are ready for your review. Can we talk Thursday at 10:30?", false],
    ["DH", "Daniel Haile", "Yes, Thursday works. I've uploaded the marriage certificate too.", true], ["SA", "Selam Abebe", "Got it, thank you. I've sent the meeting link.", false]];
  return (
    <Panel label="A secure message thread between attorney and client, with a video consultation link">
      <b className="mb-3.5 block">Messages · Family petition</b>
      {m.map(([a, b, c, me], i) => (
        <div key={i} className={cx("mb-3 flex gap-2.5", me && "flex-row-reverse")}>
          <span className={cx("grid h-[30px] w-[30px] flex-none place-items-center rounded-full text-[11px] font-bold text-white", me ? "bg-sky-500" : "bg-pp-flame")}>{a}</span>
          <div className={cx("max-w-[340px] rounded-[14px] px-3 py-2.5 text-[13.5px] leading-snug", me ? "bg-pp-navy text-white" : "bg-[#F6F2EE]")}><b className="mb-0.5 block text-xs opacity-75">{b}</b>{c}</div>
        </div>
      ))}
      <div className="mt-1.5 flex items-center gap-3 rounded-[14px] bg-pp-peach px-3.5 py-3">
        <Video size={20} className="text-pp-flame" /><div className="flex-1"><b className="block text-sm">Video consultation</b><span className="text-xs text-pp-sub">Thu Dec 4, 10:30–11:15 Pacific</span></div>
        <span className="rounded-[9px] bg-pp-flame px-3 py-1.5 text-[12.5px] font-bold text-white">Join</span>
      </div>
    </Panel>
  );
}

export function AuditPanel() {
  const rows = [["Nov 24, 4:12 PM", "Selam Abebe", "Moved matter to Forms"], ["Nov 24, 3:58 PM", "Selam Abebe", "Shared I-130 draft v2 with client"],
    ["Nov 22, 9:03 AM", "Hana Lee (staff)", "Requested birth certificate"], ["Nov 21, 6:40 PM", "Daniel Haile (client)", "Uploaded passport photo page"], ["Nov 20, 11:15 AM", "Selam Abebe", "Fee agreement signed by client"]];
  return (
    <Panel label="Audit log showing who changed what on a matter, and when, with export">
      <div className="mb-2 flex items-center justify-between"><b>Audit log</b><span className="rounded-[9px] border border-[#E1E6F0] px-2.5 py-1.5 text-[12.5px]">Export CSV</span></div>
      {rows.map(([a, b, c]) => (
        <div key={a} className="grid grid-cols-[110px_1fr] gap-x-2.5 border-t border-[#EEF1F6] py-2.5 text-[13px] sm:grid-cols-[130px_150px_1fr]">
          <span className="text-pp-sub">{a}</span><b>{b}</b><span className="col-span-2 sm:col-span-1">{c}</span>
        </div>
      ))}
    </Panel>
  );
}
