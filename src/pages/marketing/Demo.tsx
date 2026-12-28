import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Mail } from "lucide-react";
import { Button, Container, Field, Notice, cx, inputCls } from "@/components/marketing/ui";
import { OrangeHero } from "@/components/marketing/Layout";
import { useSite } from "@/lib/marketing/site";
import { isEmail, submitLead, type LeadKind } from "@/lib/marketing/leads";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

const SIZES = ["Just me", "2–5", "6–20", "21+"];
const SLOTS = ["Weekday mornings", "Weekday afternoons", "Any time this week", "Next week"];

export default function Demo() {
  const [params] = useSearchParams();
  const plan = params.get("plan");
  const topic = params.get("topic");
  const { site, founding, practiceAreas, plans } = useSite();
  const kind: LeadKind = plan?.endsWith("-waitlist") ? "waitlist" : plan === "founding" ? "pilot" : topic === "security" ? "security_overview" : "demo";
  const waitPlan = plans.find((p) => `${p.code}-waitlist` === plan);
  const copy = {
    demo: ["Book a 20-minute demo", "We'll set it up with your practice areas and show you a real matter moving from booking to invoice."],
    pilot: ["Claim a founding place", founding.enabled && founding.remaining > 0 ? `${founding.remaining} of ${founding.places} founding places left: ${founding.line.charAt(0).toLowerCase()}${founding.line.slice(1)}` : "Founding places are full. Tell us about your firm and we'll set up a demo."],
    waitlist: [`Join the ${waitPlan?.name ?? "Growth"} waitlist`, waitPlan ? `${waitPlan.features.filter((f) => !f.startsWith("Everything")).slice(0, 4).join(", ")}. We'll tell you the day it's live.` : "We'll tell you the day it's live."],
    security_overview: ["Get our security overview", "We'll send it in writing and answer your firm's questionnaire."],
  }[kind];
  useSeo(`${copy[0]} · ${site.name}`, copy[1]);

  const initialPractice = params.get("practice");
  const [f, setF] = useState({ full_name: "", firm_name: "", email: "", phone: "", firm_size: "", message: "" });
  const [areas, setAreas] = useState<string[]>(() => {
    const p = practiceAreas.find((x) => x.slug === initialPractice);
    return p ? [p.name] : [];
  });
  const [slot, setSlot] = useState(SLOTS[0]);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [honey, setHoney] = useState("");
  const [via, setVia] = useState<"api" | "email">("api");

  const errors = useMemo(() => ({
    full_name: f.full_name.trim() ? "" : "Enter your name.",
    firm_name: f.firm_name.trim() ? "" : "Enter your firm's name.",
    email: isEmail(f.email) ? "" : "Enter a work email, like name@firm.com.",
    firm_size: f.firm_size ? "" : "Choose your firm size.",
  }), [f]);
  const valid = Object.values(errors).every((e) => !e);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const toggle = (n: string) => setAreas((a) => (a.includes(n) ? a.filter((x) => x !== n) : [...a, n]));

  const next = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    if (kind === "demo" || kind === "pilot") setStep(2);
    else void send();
  };
  async function send() {
    setBusy(true);
    setError("");
    const r = await submitLead({ kind, ...f, practice_areas: areas, preferred_slot: kind === "demo" || kind === "pilot" ? slot : undefined, plan: plan ?? undefined, website: honey }, site.contactEmail || undefined);
    setBusy(false);
    if (r.ok === true) { setVia(r.via); setStep(3); } else setError(r.error);
  }

  return (
    <>
      <OrangeHero>
        <Container className="grid gap-10 pb-20 pt-12 lg:grid-cols-[1fr_520px] lg:items-start lg:pt-16">
          <div className="lg:pt-10">
            <p className="mb-4 text-sm font-bold">{kind === "demo" ? "Demo" : "Practice Portal"}</p>
            <h1 className="pp-display text-[40px] md:text-[60px]">{copy[0]}</h1>
            <p className="mt-5 max-w-[480px] text-[18px] font-medium leading-relaxed text-pp-brown">{copy[1]}</p>
            <ul className="mt-8 space-y-3 text-[16px] font-semibold">
              {["See your own practice areas set up", "Client booking, intake and portal, live", "Pricing and setup, answered on the call"].map((x) => (
                <li key={x} className="flex items-center gap-3"><CheckCircle2 size={20} aria-hidden />{x}</li>))}
            </ul>
          </div>
          <div className="rounded-[32px] bg-white p-7 shadow-pp-float md:p-9">
            {step === 3 ? (
              <div className="py-6 text-center" role="status">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50"><CheckCircle2 size={30} className="text-emerald-600" aria-hidden /></span>
                <h2 className="mt-5 text-[26px] font-extrabold tracking-tight">{via === "email" ? "Your email is ready to send" : "Request received"}</h2>
                <p className="mt-2 text-pp-sub">{via === "email" ? "Your email app opened with everything filled in. Press send and we'll reply within one business day." : "We'll email you within one business day to confirm a time."}</p>
                <Link to={PATHS.home} className="mt-6 inline-block font-bold text-pp-flame hover:underline">Back to home</Link>
              </div>
            ) : step === 2 ? (
              <div>
                <p className="text-sm font-bold text-pp-flame">Step 2 of 2</p>
                <h2 className="mt-1 text-[26px] font-extrabold tracking-tight">When suits you?</h2>
                <p className="mb-5 mt-1 text-pp-sub">Pacific time. We'll confirm the exact slot by email.</p>
                <div role="radiogroup" aria-label="Preferred time" className="grid grid-cols-2 gap-2.5">
                  {SLOTS.map((s) => (
                    <button key={s} role="radio" aria-checked={slot === s} onClick={() => setSlot(s)}
                      className={cx("rounded-[14px] border-2 px-3 py-3.5 text-[14.5px] font-bold", slot === s ? "border-pp-flame bg-pp-peach" : "border-[#F0E4D8]")}>{s}</button>
                  ))}
                </div>
                <Field label="Anything we should know? (optional)" htmlFor="msg">
                  <textarea id="msg" rows={3} className={cx(inputCls(), "mt-5")} value={f.message} onChange={set("message")} placeholder="Current software, number of open matters, deadlines" />
                </Field>
                {error && <Notice>{error}</Notice>}
                <div className="flex gap-3">
                  <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
                  <Button className="flex-1" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send request"}</Button>
                </div>
              </div>
            ) : (
              <form onSubmit={next} noValidate>
                <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} /></label></div>
                {(kind === "demo" || kind === "pilot") && <p className="mb-4 text-sm font-bold text-pp-flame">Step 1 of 2</p>}
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <Field label="Your name" htmlFor="n" error={touched ? errors.full_name : ""}><input id="n" autoComplete="name" className={inputCls(touched && !!errors.full_name)} value={f.full_name} onChange={set("full_name")} /></Field>
                  <Field label="Firm name" htmlFor="fn" error={touched ? errors.firm_name : ""}><input id="fn" autoComplete="organization" className={inputCls(touched && !!errors.firm_name)} value={f.firm_name} onChange={set("firm_name")} /></Field>
                </div>
                <Field label="Work email" htmlFor="e" error={touched ? errors.email : ""}><input id="e" type="email" autoComplete="email" className={inputCls(touched && !!errors.email)} value={f.email} onChange={set("email")} placeholder="name@firm.com" /></Field>
                <Field label="Phone (optional)" htmlFor="p"><input id="p" type="tel" autoComplete="tel" className={inputCls()} value={f.phone} onChange={set("phone")} /></Field>
                <Field label="Firm size" error={touched ? errors.firm_size : ""}>
                  <div role="radiogroup" aria-label="Firm size" className="grid grid-cols-4 gap-2">
                    {SIZES.map((s) => (
                      <button type="button" key={s} role="radio" aria-checked={f.firm_size === s} onClick={() => setF((x) => ({ ...x, firm_size: s }))}
                        className={cx("rounded-xl border-2 py-2.5 text-[13.5px] font-bold", f.firm_size === s ? "border-pp-navy bg-pp-navy text-white" : "border-[#F0E4D8]")}>{s}</button>
                    ))}
                  </div>
                </Field>
                <Field label="Practice areas">
                  <div className="flex flex-wrap gap-2">
                    {practiceAreas.map((p) => (
                      <button type="button" key={p.slug} aria-pressed={areas.includes(p.name)} onClick={() => toggle(p.name)}
                        className={cx("rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-semibold", areas.includes(p.name) ? "border-pp-navy bg-pp-navy text-white" : "border-[#EADFD3]")}>{p.name}</button>
                    ))}
                  </div>
                </Field>
                {error && <Notice>{error}</Notice>}
                <Button type="submit" className="mt-2 w-full" disabled={busy}>{kind === "demo" || kind === "pilot" ? "Continue" : busy ? "Sending…" : copy[0]}</Button>
                {site.contactEmail && <p className="mt-4 flex items-center justify-center gap-2 text-[13px] text-pp-sub"><Mail size={14} aria-hidden />Or email <a className="font-bold text-pp-ink" href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a></p>}
              </form>
            )}
          </div>
        </Container>
      </OrangeHero>
      <div className="h-px" />
    </>
  );
}
