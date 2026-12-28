import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Mail, Phone, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useCan } from "@/lib/platform/auth";
import { ago, date, dateTime } from "@/lib/platform/format";
import type { Firm, Lead, LeadStage, TeamMember } from "@/lib/platform/types";
import { Avatar, Badge, Button, Card, CardHeader, Confirm, ErrorNote, Field, Input, Modal, PageHeader, Select, Skeleton, StatusBadge, Textarea, useToast, cx } from "@/components/platform/ui";
import { KIND_LABEL, STAGES } from "@/lib/platform/leadLabels";

export default function LeadDetail() {
  const { id = "" } = useParams();
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ["lead", id], queryFn: () => api<Lead>(`/leads/${id}`) });
  const team = useQuery({ queryKey: ["team-directory"], queryFn: () => api<Pick<TeamMember, "id" | "name">[]>("/team/directory") });
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState("");
  const [params, setParams] = useSearchParams();
  const [lost, setLost] = useState(params.get("lost") === "1");
  const [convert, setConvert] = useState(params.get("convert") === "1");
  // Arriving from the board after dropping a card on Won: open Convert to firm once, then tidy the URL.
  useEffect(() => { if (params.get("convert") || params.get("lost")) setParams({}, { replace: true }); }, [params, setParams]);
  const [del, setDel] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["lead", id] }); qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["overview"] }); };
  const patch = useMutation({
    mutationFn: (body: Partial<Lead>) => api(`/leads/${id}`, { method: "PATCH", body }),
    onSuccess: () => { refresh(); setEditing(false); setLost(false); setReason(""); toast("Lead updated"); }, onError: (e: ApiError) => toast(e.message, "error"),
  });
  const addNote = useMutation({ mutationFn: () => api(`/leads/${id}/notes`, { method: "POST", body: { body: note } }), onSuccess: () => { setNote(""); refresh(); } });
  const conv = useMutation({
    mutationFn: () => api<Firm>(`/leads/${id}/convert`, { method: "POST" }),
    onSuccess: (f) => { refresh(); qc.invalidateQueries({ queryKey: ["firms"] }); toast(`${f.name} is now a firm`); nav(`/platform/firms/${f.id}`); },
    onError: (e: Error) => { toast(e.message, "error"); setConvert(false); },
  });
  const remove = useMutation({ mutationFn: () => api(`/leads/${id}`, { method: "DELETE" }), onSuccess: () => { refresh(); toast("Lead deleted"); nav("/platform/leads"); }, onError: (e: Error) => { setDel(false); toast(e.message, "error"); } });

  if (q.error) return <ErrorNote error={q.error} />;
  const l = q.data;
  if (!l) return <Skeleton className="h-96" />;
  const write = can("leads:write");
  return (
    <>
      <PageHeader back={{ to: "/platform/leads", label: "Leads" }} title={<span className="flex flex-wrap items-center gap-3">{l.firmName}<StatusBadge status={l.stage} /></span>}
        sub={`${KIND_LABEL[l.kind]} · received ${dateTime(l.createdAt)}${l.sourcePath ? ` from ${l.sourcePath}` : ""}`}
        actions={<>
          {l.firm ? <Link to={`/platform/firms/${l.firm.id}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:bg-cream"><Building2 size={15} aria-hidden />Open firm</Link>
            : can("firms:write") && <Button variant="accent" icon={<Building2 size={16} />} onClick={() => setConvert(true)}>Convert to firm</Button>}
          {write && <Button variant="outline" onClick={() => setEditing(true)}>Edit contact</Button>}
          {write && !l.firmId && l.canDelete !== false && <Button variant="outline" aria-label="Delete lead" onClick={() => setDel(true)}><Trash2 size={16} /></Button>}
        </>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Stage" />
            <div className="flex flex-wrap gap-2">
              {STAGES.map((s) => (
                <button key={s.key} disabled={!write || patch.isPending} onClick={() => (s.key === "LOST" ? setLost(true) : s.key === "WON" && !l.firmId ? setConvert(true) : patch.mutate({ stage: s.key as LeadStage }))}
                  className={cx("rounded-full border px-3.5 py-2 text-[13px] font-semibold transition disabled:opacity-60", l.stage === s.key ? "border-navy bg-navy text-white" : "border-line bg-white text-sub hover:text-ink")}>{s.label}</button>
              ))}
            </div>
            {l.stage === "LOST" && l.lostReason && <p className="mt-3 text-sm text-sub">Lost because: {l.lostReason}</p>}
          </Card>
          <Card>
            <CardHeader title="Their request" />
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-[12px] font-semibold text-sub">Practice areas</dt><dd className="mt-1 flex flex-wrap gap-1.5">{l.practiceAreas.length ? l.practiceAreas.map((p) => <Badge key={p}>{p}</Badge>) : "—"}</dd></div>
              <div><dt className="text-[12px] font-semibold text-sub">Firm size</dt><dd className="mt-1">{l.firmSize ?? "—"}</dd></div>
              <div><dt className="text-[12px] font-semibold text-sub">Preferred time</dt><dd className="mt-1">{l.preferredSlot ?? "—"}</dd></div>
              <div><dt className="text-[12px] font-semibold text-sub">Plan interest</dt><dd className="mt-1">{l.plan ?? "—"}</dd></div>
            </dl>
            {l.message && <div className="mt-4 whitespace-pre-wrap rounded-xl bg-cream p-4 text-sm leading-relaxed">{l.message}</div>}
          </Card>
          <Card>
            <CardHeader title="Notes" sub="Visible to the team only." />
            <ol className="mb-4 space-y-3">
              {l.notes?.length ? l.notes.map((n) => (
                <li key={n.id} className="flex gap-3"><Avatar name={n.author?.name ?? "?"} size={28} /><div className="min-w-0 flex-1 rounded-xl bg-cream px-3.5 py-2.5"><p className="text-[12px] text-sub"><b className="text-ink">{n.author?.name ?? "Former teammate"}</b> · {ago(n.createdAt)}</p><p className="mt-0.5 whitespace-pre-wrap text-sm">{n.body}</p></div></li>
              )) : <p className="text-sm text-sub">No notes yet.</p>}
            </ol>
            {write && (
              <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }} className="space-y-2">
                <Textarea aria-label="New note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Call summary, objections, next steps" />
                <div className="flex justify-end"><Button size="sm" type="submit" loading={addNote.isPending} disabled={!note.trim()}>Add note</Button></div>
              </form>
            )}
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Contact" />
            <p className="font-bold">{l.fullName}</p>
            <a href={`mailto:${l.email}`} className="mt-1 flex items-center gap-2 text-sm text-flame hover:underline"><Mail size={15} aria-hidden />{l.email}</a>
            {l.phone && <a href={`tel:${l.phone}`} className="mt-1 flex items-center gap-2 text-sm text-sub"><Phone size={15} aria-hidden />{l.phone}</a>}
            {!!l.related?.length && <p className="mt-3 text-[12.5px] text-sub">Also sent {l.related.length} other {l.related.length === 1 ? "request" : "requests"}.</p>}
          </Card>
          <Card>
            <CardHeader title="Follow-up" />
            <div className="space-y-4">
              <Field label="Owner" htmlFor="lo">
                <Select id="lo" disabled={!write} value={l.ownerId ?? ""} onChange={(e) => patch.mutate({ ownerId: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {(team.data ?? (l.owner ? [l.owner] : [])).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </Select>
              </Field>
              <Field label="Next step on" htmlFor="ln" hint={l.nextStepAt ? `Currently ${date(l.nextStepAt)}` : undefined}>
                <Input id="ln" type="date" disabled={!write} defaultValue={l.nextStepAt?.slice(0, 10) ?? ""} onBlur={(e) => { const v = e.target.value; if (v !== (l.nextStepAt?.slice(0, 10) ?? "")) patch.mutate({ nextStepAt: v || null }); }} />
              </Field>
            </div>
          </Card>
        </div>
      </div>
      {editing && <Modal open onClose={() => setEditing(false)} title="Edit lead contact" sub="Updates this lead only. Linked firm details are managed separately.">
        <form className="grid gap-3" onSubmit={event => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          patch.mutate({
            fullName: String(fields.get("fullName")).trim(), email: String(fields.get("email")).trim(),
            firmName: String(fields.get("firmName")).trim(), phone: String(fields.get("phone")).trim() || null,
            firmSize: String(fields.get("firmSize")).trim() || null,
          });
        }}>
          <Field label="Name" htmlFor="lead-name"><Input id="lead-name" name="fullName" required defaultValue={l.fullName} /></Field>
          <Field label="Email" htmlFor="lead-email"><Input id="lead-email" type="email" name="email" required defaultValue={l.email} /></Field>
          <Field label="Firm" htmlFor="lead-firm"><Input id="lead-firm" name="firmName" required defaultValue={l.firmName} /></Field>
          <Field label="Phone" htmlFor="lead-phone"><Input id="lead-phone" name="phone" defaultValue={l.phone ?? ""} /></Field>
          <Field label="Firm size" htmlFor="lead-size"><Input id="lead-size" name="firmSize" defaultValue={l.firmSize ?? ""} /></Field>
          <Button type="submit" loading={patch.isPending}>Save contact</Button>
        </form>
      </Modal>}
      <Modal open={lost} onClose={() => setLost(false)} title="Mark as lost" footer={<><Button variant="outline" onClick={() => setLost(false)}>Cancel</Button><Button disabled={!reason.trim()} loading={patch.isPending} onClick={() => { patch.mutate({ stage: "LOST", lostReason: reason }); }}>Mark lost</Button></>}>
        <Field label="Why didn't it work out?" htmlFor="lr" hint="Helps spot patterns, e.g. price, timing or a missing feature."><Input id="lr" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>
      <Confirm open={convert} onClose={() => setConvert(false)} onConfirm={() => conv.mutate()} loading={conv.isPending} title={`Turn ${l.firmName} into a firm?`} confirmLabel="Create firm"
        text={<>This creates the firm with {l.fullName} as owner and marks the lead as won. The firm starts on a trial. Then set up their plan from the firm's page.</>} />
      <Confirm open={del} onClose={() => setDel(false)} onConfirm={() => remove.mutate()} loading={remove.isPending} danger title="Delete this lead?" confirmLabel="Delete lead" text="Use this for spam or duplicates. It can't be undone." />
    </>
  );
}
