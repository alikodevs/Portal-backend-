/**
 * Website content editor. Every section is edited as a draft and goes live for
 * everyone when published. The forms are generated from a field spec per section.
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, History, Plus, RotateCcw, Rocket, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { loadContent } from "@/lib/platform/catalog";
import { useCan } from "@/lib/platform/auth";
import { ago, dateTime } from "@/lib/platform/format";
import { Badge, Button, Card, Confirm, ErrorNote, Field, Input, Modal, Notice, PageHeader, Select, Skeleton, Textarea, Toggle, useToast, cx } from "@/components/platform/ui";

type Entry = { key: string; label: string; draft: unknown; published: unknown; changed: boolean; updatedAt: string | null; publishedAt: string | null };
type Release = { id: string; createdAt: string; publishedBy: string | null; note: string | null };
const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined) ?? "https://practiceportal.alikohub.com";

// ---------- field specs ----------
type Spec =
  | { k: string; label: string; t: "text" | "email" | "color"; hint?: string; max?: number }
  | { k: string; label: string; t: "textarea"; hint?: string; rows?: number; max?: number }
  | { k: string; label: string; t: "toggle"; hint?: string }
  | { k: string; label: string; t: "icon" }
  | { k: string; label: string; t: "strings"; max: number; hint?: string }
  | { k: string; label: string; t: "group"; fields: Spec[] }
  | { k: string; label: string; t: "list"; fields: Spec[]; max: number; title: (v: Record<string, unknown>, i: number) => string; blank: () => unknown; reorder?: boolean }
  | { k: string; label: string; t: "pairs"; max: number; a: string; b: string }
  | { k: string; label: string; t: "rows4"; max: number; cols: [string, string, string, string] };

const hero = (k: string, label: string): Spec => ({ k, label, t: "group", fields: [{ k: "title", label: "Heading", t: "text", max: 160 }, { k: "lede", label: "Intro", t: "textarea", rows: 2, max: 400 }] });
const iconCard = (label: string, max: number): Spec[] => [{ k: "", label, t: "list", max, title: (v) => String(v.title || "New item"), blank: () => ({ icon: "shield", title: "", text: "" }), reorder: true,
  fields: [{ k: "icon", label: "Icon", t: "icon" }, { k: "title", label: "Title", t: "text", max: 60 }, { k: "text", label: "Text", t: "textarea", rows: 2, max: 200 }] }];

const SPECS: Record<string, { help: string; fields: Spec[]; root?: boolean; where: string }> = {
  site: { where: "/", help: "Name, contact email, announcement bar and the founding offer shown across the site.", fields: [
    { k: "name", label: "Product name", t: "text", max: 60 }, { k: "city", label: "City", t: "text", max: 80 }, { k: "domain", label: "Website address", t: "text", max: 120 },
    { k: "contactEmail", label: "Contact email", t: "email", hint: "Shown in the footer and on forms. Leave empty to use the support email from Settings." },
    { k: "footerBlurb", label: "Footer description", t: "textarea", rows: 2, max: 200 },
    { k: "announcement", label: "Announcement bar", t: "group", fields: [{ k: "enabled", label: "Show the announcement bar", t: "toggle" }, { k: "text", label: "Text", t: "text", max: 160 }, { k: "link", label: "Link (optional)", t: "text", max: 200, hint: "A page like /pricing or a full address" }] },
    { k: "founding", label: "Founding offer", t: "group", fields: [{ k: "enabled", label: "Show the founding offer", t: "toggle", hint: "Places left are counted from founding firms automatically." }, { k: "line", label: "Offer line", t: "text", max: 200 }] },
  ] },
  home: { where: "/", help: "The homepage headline, the two-sides section, pricing intro and closing band.", fields: [
    { k: "heroTitle", label: "Headline", t: "text", max: 120 }, { k: "heroLede", label: "Intro", t: "textarea", rows: 3, max: 400 },
    { k: "firmTitle", label: "Firm card heading", t: "text", max: 80 }, { k: "firmItems", label: "Firm card points", t: "strings", max: 6 },
    { k: "clientTitle", label: "Client card heading", t: "text", max: 80 }, { k: "clientItems", label: "Client card points", t: "strings", max: 6 },
    { k: "pricingTitle", label: "Pricing heading", t: "text", max: 120 }, { k: "pricingLede", label: "Pricing intro", t: "text", max: 240 },
    { k: "closingTitle", label: "Closing band heading", t: "text", max: 140 },
  ] },
  pages: { where: "/product", help: "The heading and intro at the top of each page, plus the About page.", fields: [
    hero("product", "Product page"), hero("practices", "Practice areas page"), hero("clientPortal", "Client portal page"), hero("pricing", "Pricing page"), hero("security", "Security page"), hero("about", "About page"),
    { k: "aboutValues", label: "About: what we believe", t: "list", max: 6, title: (v) => String(v.title || "New value"), blank: () => ({ title: "", text: "" }), reorder: true, fields: [{ k: "title", label: "Title", t: "text", max: 80 }, { k: "text", label: "Text", t: "textarea", rows: 2, max: 300 }] },
    { k: "aboutStory", label: "About: where we're starting", t: "textarea", rows: 3, max: 600 },
  ] },
  practiceAreas: { root: true, where: "/practice-areas", help: "Each practice's stages, intake questions and document checklist. Turned-off practices disappear from the website.", fields: [
    { k: "", label: "Practice areas", t: "list", max: 16, reorder: true, title: (v) => `${v.name || "New practice"}${v.enabled === false ? " (hidden)" : ""}`,
      blank: () => ({ slug: "", name: "", icon: "scale", color: "#F36302", enabled: true, stages: ["Intake", "Review"], cases: [], intake: [], docs: [] }),
      fields: [
        { k: "name", label: "Name", t: "text", max: 60 }, { k: "slug", label: "Web address", t: "text", hint: "Lowercase and dashes, e.g. family-law. Changing it changes the page link." },
        { k: "enabled", label: "Show on the website", t: "toggle" }, { k: "icon", label: "Icon", t: "icon" }, { k: "color", label: "Colour", t: "color" },
        { k: "stages", label: "Stages, in order", t: "strings", max: 10 }, { k: "cases", label: "Common matters", t: "strings", max: 12 },
        { k: "intake", label: "Intake asks", t: "strings", max: 12 }, { k: "docs", label: "Document checklist", t: "strings", max: 12 },
      ] },
  ] },
  flow: { root: true, where: "/", help: "The five-step “From first call to closed file” section.", fields: [
    { k: "", label: "Steps", t: "list", max: 6, reorder: true, title: (v, i) => `${i + 1}. ${v.title || "New step"}`, blank: () => ({ title: "", text: "" }), fields: [{ k: "title", label: "Title", t: "text", max: 60 }, { k: "text", label: "Text", t: "textarea", rows: 2, max: 220 }] },
  ] },
  setup: { root: true, where: "/pricing", help: "The “Live in two weeks” timeline.", fields: [
    { k: "", label: "Steps", t: "list", max: 6, reorder: true, title: (v) => `${v.when || "When"}: ${v.title || "New step"}`, blank: () => ({ when: "", title: "", text: "" }),
      fields: [{ k: "when", label: "When", t: "text", max: 30 }, { k: "title", label: "Title", t: "text", max: 60 }, { k: "text", label: "Text", t: "textarea", rows: 2, max: 200 }] },
  ] },
  compare: { root: true, where: "/pricing", help: "The plan comparison table. Use ✓ for included and — for not included.", fields: [
    { k: "", label: "Groups", t: "list", max: 8, reorder: true, title: (v) => String(v.group || "New group"), blank: () => ({ group: "", rows: [] }),
      fields: [{ k: "group", label: "Group name", t: "text", max: 60 }, { k: "rows", label: "Rows", t: "rows4", max: 12, cols: ["Feature", "Solo", "Practice", "Growth"] }] },
  ] },
  addons: { root: true, where: "/pricing", help: "Add-ons and larger firms, on the pricing page.", fields: iconCard("Add-ons", 8) },
  security: { root: true, where: "/security", help: "The protection points on the Security page. Only list what's true today.", fields: iconCard("Security points", 9) },
  faqs: { where: "/pricing", help: "Questions and answers on the Pricing, Client portal and Security pages.", fields: [
    { k: "pricing", label: "Pricing page", t: "pairs", max: 16, a: "Question", b: "Answer" },
    { k: "client", label: "Client portal page", t: "pairs", max: 16, a: "Question", b: "Answer" },
    { k: "security", label: "Security page", t: "pairs", max: 16, a: "Question", b: "Answer" },
  ] },
  legal: { where: "/terms", help: "Terms of service and privacy policy. Have counsel review changes before publishing.", fields: ["terms", "privacy"].map((k) => ({
    k, label: k === "terms" ? "Terms of service" : "Privacy policy", t: "group" as const, fields: [
      { k: "updated", label: "Last updated", t: "text" as const, max: 40, hint: "e.g. January 5, 2027" },
      { k: "sections", label: "Sections", t: "list" as const, max: 30, reorder: true, title: (v: Record<string, unknown>) => String(v.h || "New section"), blank: () => ({ h: "", p: "" }),
        fields: [{ k: "h", label: "Heading", t: "text" as const, max: 100 }, { k: "p", label: "Text", t: "textarea" as const, rows: 5, max: 2000 }] },
    ],
  })) },
};

// ---------- path helpers ----------
type Path = (string | number)[];
const getAt = (o: unknown, p: Path): unknown => p.reduce<unknown>((a, k) => (a == null ? a : (a as Record<string | number, unknown>)[k]), o);
function setAt<T>(o: T, p: Path, v: unknown): T {
  if (!p.length) return v as T;
  const [h, ...rest] = p;
  const base: Record<string | number, unknown> = Array.isArray(o) ? [...(o as unknown[])] as unknown as Record<number, unknown> : { ...(o as Record<string, unknown>) };
  base[h] = setAt(base[h], rest, v);
  return base as T;
}
const join = (p: Path) => p.join(".");

// ---------- page ----------
export default function Website() {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["content"], queryFn: loadContent });
  const [key, setKey] = useState("site");
  // The draft being edited, tagged with its section so a stale value is never drawn with another section's form.
  const [state, setState] = useState<{ key: string; value: unknown } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [publishing, setPublishing] = useState(false);
  const [history, setHistory] = useState(false);
  const [discard, setDiscard] = useState(false);
  const entry = q.data?.entries.find((e) => e.key === key);
  useEffect(() => { if (entry) { setState({ key: entry.key, value: structuredClone(entry.draft) }); setErrors({}); } }, [entry?.key, entry?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const value = state?.key === key ? state.value : null;
  const setValue = (v: unknown) => setState({ key, value: v });
  const dirty = useMemo(() => entry && value !== null && JSON.stringify(value) !== JSON.stringify(entry.draft), [entry, value]);
  const changedCount = q.data?.entries.filter((e) => e.changed).length ?? 0;

  const save = useMutation({
    mutationFn: () => api(`/content/${key}`, { method: "PUT", body: { value } }),
    onSuccess: () => { setErrors({}); qc.invalidateQueries({ queryKey: ["content"] }); toast("Draft saved. Publish to put it live."); },
    onError: (e: ApiError) => { setErrors(e.fields); toast(e.message, "error"); },
  });
  const disc = useMutation({
    mutationFn: () => api(`/content/${key}/discard`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["content"] }); setDiscard(false); toast("Draft changes thrown away"); },
  });

  function pick(k: string) {
    if (dirty && !window.confirm("You have unsaved changes in this section. Leave without saving?")) return;
    setKey(k);
  }

  if (q.error) return <ErrorNote error={q.error} retry={() => q.refetch()} />;
  if (q.data?.readOnly) return (
    <>
      <PageHeader title="Website" sub="The connected server provides read-only access to website sections." />
      <Card>
        {!q.data.entries.length && <p className="text-sm text-sub">No website sections yet.</p>}
        {q.data.entries.map((section) => (
          <details key={section.key} className="border-b border-line py-3">
            <summary className="cursor-pointer font-semibold">{section.label} · {section.published == null ? "Draft" : "Published"}</summary>
            <pre className="mt-3 overflow-auto whitespace-pre-wrap break-words text-sm">{JSON.stringify(section.draft, null, 2)}</pre>
          </details>
        ))}
      </Card>
    </>
  );
  const spec = SPECS[key];
  const writable = can("content:write");
  return (
    <>
      <PageHeader title="Website" sub="Edit the public site. Changes are saved as drafts and go live for everyone when you publish."
        actions={<>
          <a href={SITE_URL} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-cream">View live site<ExternalLink size={15} aria-hidden /></a>
          <Button variant="outline" icon={<History size={16} />} onClick={() => setHistory(true)}>History</Button>
          {can("content:publish") && <Button variant="accent" icon={<Rocket size={16} />} disabled={!changedCount || !!dirty} onClick={() => setPublishing(true)}>Publish{changedCount ? ` ${changedCount} ${changedCount === 1 ? "section" : "sections"}` : ""}</Button>}
        </>} />
      {q.data?.lastRelease && <p className="-mt-3 mb-4 text-[13px] text-sub">Last published {ago(q.data.lastRelease.createdAt)}{q.data.lastRelease.publishedBy ? ` by ${q.data.lastRelease.publishedBy}` : ""}.</p>}
      <div className="grid gap-4 lg:grid-cols-[250px_1fr]">
        <Card pad={false} className="h-fit lg:sticky lg:top-20">
          <nav className="p-2" aria-label="Website sections">
            {q.data ? q.data.entries.map((e) => (
              <button key={e.key} onClick={() => pick(e.key)} aria-current={key === e.key ? "page" : undefined}
                className={cx("flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold", key === e.key ? "bg-navy text-white" : "text-ink hover:bg-cream")}>
                {e.label}{e.changed && <span className={cx("h-2 w-2 rounded-full", key === e.key ? "bg-sun" : "bg-flame")} aria-label="Unpublished changes" />}
              </button>
            )) : <Skeleton className="h-80" />}
          </nav>
        </Card>
        <Card>
          {!entry || value === null ? <Skeleton className="h-96" /> : (
            <>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-extrabold">{entry.label}{entry.changed && <Badge tone="orange">Unpublished changes</Badge>}</h2>
                  <p className="mt-0.5 max-w-xl text-[13px] text-sub">{spec.help}</p>
                </div>
                <a href={`${SITE_URL}${spec.where}`} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-flame hover:underline">See it live</a>
              </div>
              {Object.keys(errors).length > 0 && <div className="mb-4"><Notice tone="warn"><b>Fix the highlighted fields:</b> {Object.values(errors).slice(0, 3).join(" ")}</Notice></div>}
              <fieldset disabled={!writable} className="space-y-5">
                {spec.fields.map((f) => <FieldEditor key={f.k || "root"} spec={f} value={value} path={f.k ? [f.k] : []} onChange={setValue} errors={errors} icons={q.data!.icons} />)}
              </fieldset>
              {writable && (
                <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 flex flex-wrap items-center gap-2 rounded-b-2xl border-t border-line bg-white/95 px-5 py-3 backdrop-blur">
                  <span className="text-[13px] text-sub">{dirty ? "Unsaved changes" : entry.updatedAt ? `Draft saved ${ago(entry.updatedAt)}` : ""}</span>
                  <div className="ml-auto flex gap-2">
                    {entry.changed && !dirty && <Button variant="ghost" icon={<RotateCcw size={15} />} onClick={() => setDiscard(true)}>Discard draft</Button>}
                    {dirty && <Button variant="outline" onClick={() => setValue(structuredClone(entry.draft))}>Undo</Button>}
                    <Button loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Save draft</Button>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
      {publishing && <PublishModal entries={q.data!.entries.filter((e) => e.changed)} onClose={() => setPublishing(false)} />}
      {history && <HistoryModal onClose={() => setHistory(false)} />}
      <Confirm open={discard} onClose={() => setDiscard(false)} onConfirm={() => disc.mutate()} loading={disc.isPending} danger confirmLabel="Discard draft"
        title={`Discard changes to ${entry?.label}?`} text="This puts the section back to what's live on the website now." />
    </>
  );
}

// ---------- field editors ----------
function FieldEditor({ spec, value, path, onChange, errors, icons }: { spec: Spec; value: unknown; path: Path; onChange: (v: unknown) => void; errors: Record<string, string>; icons: string[] }) {
  const v = getAt(value, path);
  const set = (nv: unknown) => onChange(setAt(value, path, nv));
  const err = errors[join(path)];
  const id = `f-${join(path) || "root"}`;
  switch (spec.t) {
    case "text": case "email":
      return <Field label={spec.label} hint={spec.hint} error={err} htmlFor={id}><Input id={id} type={spec.t === "email" ? "email" : "text"} maxLength={spec.max} value={String(v ?? "")} invalid={!!err} onChange={(e) => set(e.target.value)} /></Field>;
    case "color":
      return <Field label={spec.label} error={err} htmlFor={id}><div className="flex gap-2"><input type="color" aria-label={`${spec.label} picker`} value={String(v ?? "#000000")} onChange={(e) => set(e.target.value.toUpperCase())} className="h-10 w-12 cursor-pointer rounded-xl border border-line bg-white p-1" /><Input id={id} value={String(v ?? "")} onChange={(e) => set(e.target.value)} className="w-32" /></div></Field>;
    case "textarea":
      return <Field label={spec.label} hint={spec.max ? `${String(v ?? "").length}/${spec.max}${spec.hint ? ` · ${spec.hint}` : ""}` : spec.hint} error={err} htmlFor={id}><Textarea id={id} rows={spec.rows ?? 3} maxLength={spec.max} value={String(v ?? "")} invalid={!!err} onChange={(e) => set(e.target.value)} /></Field>;
    case "toggle":
      return <Toggle checked={Boolean(v)} onChange={set} label={spec.label} description={spec.hint} />;
    case "icon":
      return <Field label={spec.label} htmlFor={id}><Select id={id} value={String(v ?? "")} onChange={(e) => set(e.target.value)}>{icons.map((i) => <option key={i} value={i}>{i.replace(/-/g, " ")}</option>)}</Select></Field>;
    case "strings": {
      const arr = (v as string[]) ?? [];
      return (
        <Field label={spec.label} hint={spec.hint} error={err}>
          <div className="space-y-2">
            {arr.map((s, i) => (
              <div key={i} className="flex gap-1.5">
                <Input aria-label={`${spec.label} ${i + 1}`} value={s} invalid={!!errors[join([...path, i])]} onChange={(e) => set(arr.map((x, j) => (j === i ? e.target.value : x)))} />
                <IconBtn label="Move up" disabled={i === 0} onClick={() => set(move(arr, i, -1))}><ArrowUp size={15} /></IconBtn>
                <IconBtn label="Move down" disabled={i === arr.length - 1} onClick={() => set(move(arr, i, 1))}><ArrowDown size={15} /></IconBtn>
                <IconBtn label="Remove" onClick={() => set(arr.filter((_, j) => j !== i))}><Trash2 size={15} /></IconBtn>
              </div>
            ))}
            {arr.length < spec.max && <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => set([...arr, ""])}>Add</Button>}
          </div>
        </Field>
      );
    }
    case "group":
      return (
        <div className="rounded-2xl border border-line p-4">
          <p className="mb-3 text-sm font-bold">{spec.label}</p>
          <div className="space-y-4">{spec.fields.map((f) => <FieldEditor key={f.k} spec={f} value={value} path={[...path, f.k]} onChange={onChange} errors={errors} icons={icons} />)}</div>
        </div>
      );
    case "list":
      return <ListEditor spec={spec} value={value} path={path} onChange={onChange} errors={errors} icons={icons} />;
    case "pairs": {
      const arr = (v as [string, string][]) ?? [];
      return (
        <div className="rounded-2xl border border-line p-4">
          <p className="mb-3 text-sm font-bold">{spec.label}</p>
          <div className="space-y-3">
            {arr.map(([a, b], i) => (
              <div key={i} className="rounded-xl bg-cream p-3">
                <div className="mb-2 flex gap-1.5">
                  <Input aria-label={`${spec.a} ${i + 1}`} placeholder={spec.a} value={a} onChange={(e) => set(arr.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} className="font-semibold" />
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => set(move(arr, i, -1))}><ArrowUp size={15} /></IconBtn>
                  <IconBtn label="Move down" disabled={i === arr.length - 1} onClick={() => set(move(arr, i, 1))}><ArrowDown size={15} /></IconBtn>
                  <IconBtn label="Remove" onClick={() => set(arr.filter((_, j) => j !== i))}><Trash2 size={15} /></IconBtn>
                </div>
                <Textarea aria-label={`${spec.b} ${i + 1}`} placeholder={spec.b} rows={2} value={b} onChange={(e) => set(arr.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
              </div>
            ))}
            {arr.length < spec.max && <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => set([...arr, ["", ""]])}>Add question</Button>}
          </div>
        </div>
      );
    }
    case "rows4": {
      const arr = (v as [string, string, string, string][]) ?? [];
      return (
        <Field label={spec.label}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr>{spec.cols.map((c) => <th key={c} className="pb-1.5 text-left text-[12px] font-semibold text-sub">{c}</th>)}<th /></tr></thead>
              <tbody>
                {arr.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, c) => <td key={c} className="pb-1.5 pr-1.5"><Input aria-label={`${spec.cols[c]} row ${i + 1}`} value={cell} onChange={(e) => set(arr.map((r, j) => (j === i ? (r.map((x, k) => (k === c ? e.target.value : x)) as typeof r) : r)))} /></td>)}
                    <td className="pb-1.5"><IconBtn label="Remove row" onClick={() => set(arr.filter((_, j) => j !== i))}><Trash2 size={15} /></IconBtn></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {arr.length < spec.max && <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => set([...arr, ["", "✓", "✓", "✓"]])}>Add row</Button>}
          </div>
        </Field>
      );
    }
  }
}

function ListEditor({ spec, value, path, onChange, errors, icons }: { spec: Extract<Spec, { t: "list" }>; value: unknown; path: Path; onChange: (v: unknown) => void; errors: Record<string, string>; icons: string[] }) {
  const arr = (getAt(value, path) as Record<string, unknown>[]) ?? [];
  const [open, setOpen] = useState<number | null>(arr.length <= 3 ? -1 : null);
  const set = (nv: unknown[]) => onChange(setAt(value, path, nv));
  const prefix = join(path);
  return (
    <div className="space-y-2">
      {spec.k && <p className="text-sm font-bold">{spec.label}</p>}
      {arr.map((item, i) => {
        const isOpen = open === -1 || open === i;
        const hasErr = Object.keys(errors).some((k) => k.startsWith(prefix ? `${prefix}.${i}.` : `${i}.`) || k === (prefix ? `${prefix}.${i}` : String(i)));
        return (
          <div key={i} className={cx("rounded-2xl border", hasErr ? "border-rose-300" : "border-line")}>
            <div className="flex items-center gap-1.5 px-3 py-2">
              <button type="button" className="flex flex-1 items-center gap-2 py-1 text-left text-sm font-semibold" aria-expanded={isOpen} onClick={() => setOpen(isOpen && open !== -1 ? null : i)}>
                <ChevronDown size={16} className={cx("transition", isOpen ? "rotate-0" : "-rotate-90")} aria-hidden />
                {"color" in item && <i className="h-3 w-3 rounded-full" style={{ background: String(item.color) }} aria-hidden />}
                {spec.title(item, i)}{hasErr && <span className="text-[12px] font-normal text-rose-600">needs attention</span>}
              </button>
              {spec.reorder && <>
                <IconBtn label="Move up" disabled={i === 0} onClick={() => set(move(arr, i, -1))}><ArrowUp size={15} /></IconBtn>
                <IconBtn label="Move down" disabled={i === arr.length - 1} onClick={() => set(move(arr, i, 1))}><ArrowDown size={15} /></IconBtn>
              </>}
              <IconBtn label="Remove" onClick={() => { if (window.confirm(`Remove “${spec.title(item, i)}”?`)) set(arr.filter((_, j) => j !== i)); }}><Trash2 size={15} /></IconBtn>
            </div>
            {isOpen && (
              <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
                {spec.fields.map((f) => (
                  <div key={f.k} className={cx(["textarea", "strings", "rows4", "list", "pairs", "group"].includes(f.t) && "md:col-span-2")}>
                    <FieldEditor spec={f} value={value} path={[...path, i, f.k]} onChange={onChange} errors={errors} icons={icons} />
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {arr.length < spec.max && <Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => { set([...arr, spec.blank()]); setOpen(arr.length); }}>Add {spec.label.toLowerCase().replace(/s$/, "")}</Button>}
    </div>
  );
}

const move = <T,>(arr: T[], i: number, d: number) => { const a = [...arr]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x); return a; };
const IconBtn = ({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) => (
  <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-9 w-9 flex-none place-items-center rounded-lg text-sub hover:bg-cream hover:text-ink disabled:opacity-30">{children}</button>
);

// ---------- publish and history ----------
function PublishModal({ entries, onClose }: { entries: Entry[]; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");
  const m = useMutation({
    mutationFn: () => api("/content/publish", { method: "POST", body: { note: note || undefined } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["content"] }); toast("Published. The website shows the changes within a minute."); onClose(); },
  });
  return (
    <Modal open onClose={onClose} title="Publish website changes" sub="Everyone visiting the site sees these within a minute."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="accent" loading={m.isPending} icon={<Rocket size={16} />} onClick={() => m.mutate()}>Publish now</Button></>}>
      <p className="mb-2 text-sm font-semibold">Sections with changes</p>
      <ul className="mb-4 flex flex-wrap gap-2">{entries.map((e) => <li key={e.key}><Badge tone="orange">{e.label}</Badge></li>)}</ul>
      <Field label="What changed? (optional)" htmlFor="pn" hint="Shown in History."><Input id="pn" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. New founding offer text" /></Field>
      {m.error && <p role="alert" className="mt-3 text-sm text-rose-600">{(m.error as Error).message}</p>}
    </Modal>
  );
}

function HistoryModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const can = useCan();
  const q = useQuery({ queryKey: ["releases"], queryFn: () => api<Release[]>("/content/releases") });
  const restore = useMutation({
    mutationFn: (id: string) => api(`/content/releases/${id}/restore`, { method: "POST" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["content"] }); toast("Loaded into drafts. Review, then publish to go back."); onClose(); },
  });
  return (
    <Modal open onClose={onClose} title="Publishing history" sub="Restoring loads an earlier version into your drafts. Nothing goes live until you publish.">
      {!q.data ? <Skeleton className="h-40" /> : q.data.length === 0 ? <p className="text-sm text-sub">Nothing published from the dashboard yet.</p> : (
        <ol className="divide-y divide-line">
          {q.data.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <div className="flex-1"><p className="text-sm font-semibold">{r.note || "Website update"}{i === 0 && <span className="ml-2"><Badge tone="green">Live</Badge></span>}</p><p className="text-[12.5px] text-sub">{dateTime(r.createdAt)}{r.publishedBy ? ` · ${r.publishedBy}` : ""}</p></div>
              {i > 0 && can("content:write") && <Button size="sm" variant="outline" loading={restore.isPending && restore.variables === r.id} onClick={() => restore.mutate(r.id)}>Restore</Button>}
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}
