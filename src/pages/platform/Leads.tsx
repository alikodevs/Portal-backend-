import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Columns3, List, Plus, Target } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useCan } from "@/lib/platform/auth";
import { ago, date } from "@/lib/platform/format";
import { KIND_LABEL, STAGES } from "@/lib/platform/leadLabels";
import type { LeadStage } from "@/lib/platform/types";
import { loadLeads, type LeadRow } from "@/lib/platform/catalog";
import {
  Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, SearchInput, Select, Skeleton, StatusBadge, Table, Td, Textarea, Th, useToast, cx,
} from "@/components/platform/ui";

function LeadColumn({ stage, q, kind, userId, writable, onDrag, onDrop }: {
  stage: typeof STAGES[number]; q: string; kind: string; userId: string; writable: boolean;
  onDrag: (lead: LeadRow | null) => void; onDrop: () => void;
}) {
  const [over, setOver] = useState(false);
  const list = useInfiniteQuery({
    queryKey: ["leads", userId, "board", stage.key, q, kind],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => loadLeads(q, kind, { stage: stage.key, page: pageParam, pageSize: 20 }, signal),
    getNextPageParam: last => last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
  const items = list.data?.pages.flatMap(page => page.items) ?? [];
  return (
    <section onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); onDrop(); }}
      className={cx("min-h-[420px] rounded-2xl border p-2 transition", over ? "border-flame bg-peach" : "border-transparent bg-[#F4EFE9]")}>
      <div className="flex items-center justify-between px-2 pb-2 pt-1">
        <b className="text-[13px]">{stage.label}</b>
        <span className="rounded-full bg-white px-2 text-[12px] font-semibold">{list.data?.pages[0].total ?? "…"}</span>
      </div>
      <div className="space-y-2">
        {list.isPending && <Skeleton className="h-24" />}
        {list.error && <ErrorNote error={list.error} retry={() => list.refetch()} />}
        {items.map((l) => (
          <Link key={l.id} to={`/platform/leads/${l.id}`} draggable={writable && !l.firmId} onDragStart={e => { e.dataTransfer.setData("text/plain", l.id); onDrag(l); }} onDragEnd={() => onDrag(null)}
            className="block rounded-xl border border-line bg-white p-3 shadow-card transition hover:border-[#E2D6C9]">
            <b className="block text-[13.5px] leading-snug">{l.firmName}</b>
            <span className="block text-[12.5px] text-sub">{l.fullName}{l.firmSize ? ` · ${l.firmSize}` : ""}</span>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {l.kind && <Badge tone={l.kind === "PILOT" ? "orange" : "gray"}>{KIND_LABEL[l.kind]}</Badge>}
              {l.nextStepAt && <Badge tone="violet">{date(l.nextStepAt)}</Badge>}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11.5px] text-sub"><span>{l.owner?.name ?? "Unassigned"}</span><span>{ago(l.createdAt)}</span></div>
          </Link>
        ))}

        {list.hasNextPage && <Button size="sm" variant="outline" loading={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Load more</Button>}
      </div>
    </section>
  );
}

export default function Leads() {
  const state = useListState({ createdAt: "Received", fullName: "Contact", firmName: "Firm", nextStepAt: "Next action", stage: "Stage" });
  const stage = state.params.get("stage") ?? "";
  const view = state.params.get("view") ?? (stage ? "list" : "board");
  const q = state.query.q;
  const kind = state.params.get("kind") ?? "";
  const [adding, setAdding] = useState(false);
  const can = useCan();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const list = usePagedList<LeadRow>("leads", "/leads", state, { stage, kind }, view !== "board",
    (query, signal) => loadLeads(q, kind, { ...query, stage }, signal));
  const [dragging, setDragging] = useState<LeadRow | null>(null);
  const move = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: LeadStage }) => api(`/leads/${id}`, { method: "PATCH", body: { stage } }),
    onError: (e: ApiError) => toast(e.message, "error"),
    onSuccess: async (_, { id }) => {
      await Promise.all([["leads"], ["lead", id], ["overview"]].map(queryKey => qc.invalidateQueries({ queryKey })));
    },
  });
  function drop(target: LeadStage) {
    const lead = dragging;
    setDragging(null);
    if (!lead || lead.stage === target || lead.firmId || move.isPending || !can("leads:write")) return;
    if (target === "LOST") { navigate(`/platform/leads/${lead.id}?lost=1`); return; }
    if (target === "WON") { navigate(`/platform/leads/${lead.id}?convert=1`); return; }
    move.mutate({ id: lead.id, stage: target });
  }

  return (
    <>
      <PageHeader title="Leads" sub="Demo, founding pilot and waitlist requests from the website, through to signed firms."
        actions={<>
          <div className="flex rounded-xl border border-line bg-white p-1">
            {[["board", Columns3, "Board"], ["list", List, "List"]].map(([k, I, l]) => {
              const Icon = I as typeof List;
              return <button key={k as string} onClick={() => state.change({ view: k as string, stage: k === "board" ? "" : stage })} aria-pressed={view === k} className={cx("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold", view === k ? "bg-navy text-white" : "text-sub")}><Icon size={15} aria-hidden />{l as string}</button>;
            })}
          </div>
          {can("leads:write") && <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>Add lead</Button>}
        </>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput className="w-full sm:w-72" value={state.search} onChange={state.setSearch} placeholder="Search name, firm or email" />
        <Select aria-label="Request type" className="w-52" value={kind} onChange={(e) => state.change({ kind: e.target.value })}>
          <option value="">All request types</option>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        {view !== "board" && <>
          <Select className="w-auto" value={stage} aria-label="Stage" onChange={e => state.change({ stage: e.target.value })}>
            <option value="">All stages</option>
            {STAGES.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </Select>
          <ListControls state={state} />
        </>}
      </div>
      {view === "board" ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
          <div className="grid min-w-[1100px] grid-cols-6 gap-3">
            {STAGES.map(column => <LeadColumn key={column.key} stage={column} q={q} kind={kind} userId={state.id}
              writable={can("leads:write") && !move.isPending} onDrag={setDragging} onDrop={() => drop(column.key)} />)}
          </div>
          <p className="mt-2 text-[12.5px] text-sub">Drag a card to change its stage, or open it to update.</p>
        </div>
      ) : list.error ? <ErrorNote error={list.error} /> : !list.data ? <Skeleton className="h-96" /> : (
        <Card pad={false}>
          <Table>
            <thead><tr><Th>Firm</Th><Th>Contact</Th><Th>Request</Th><Th>Stage</Th><Th>Owner</Th><Th>Received</Th></tr></thead>
            <tbody>
              {list.data.items.map((l) => (
                <tr key={l.id} className="hover:bg-cream/60">
                  <Td><Link to={`/platform/leads/${l.id}`} className="font-semibold hover:text-flame">{l.firmName}</Link><span className="block text-[12.5px] text-sub">{l.practiceAreas.join(", ") || "—"}</span></Td>
                  <Td>{l.fullName}<span className="block text-[12.5px] text-sub">{l.email}</span></Td>
                  <Td>{l.kind ? KIND_LABEL[l.kind] : "—"}</Td>
                  <Td><StatusBadge status={l.stage} /></Td>
                  <Td className="text-sub">{l.owner?.name ?? "Unassigned"}</Td>
                  <Td className="text-sub">{ago(l.createdAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {list.data.items.length === 0 && <Empty icon={<Target size={22} />} title="No leads match" />}
          <ListFooter state={state} total={list.data.total} />
        </Card>
      )}
      {adding && <AddLead onClose={() => setAdding(false)} />}
    </>
  );
}

function AddLead({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [l, setL] = useState({ fullName: "", firmName: "", email: "", phone: "", firmSize: "", kind: "DEMO", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api("/leads", { method: "POST", body: { ...l, phone: l.phone || undefined, firmSize: l.firmSize || undefined, message: l.message || undefined } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["leads"] }); toast("Lead added"); onClose(); }, onError: (e: ApiError) => setErrors(e.fields),
  });
  const up = (k: keyof typeof l) => (e: { target: { value: string } }) => setL({ ...l, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} title="Add a lead" sub="For firms you met in person, by phone or at an event."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Add lead</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact name" htmlFor="ln" error={errors.fullName}><Input id="ln" value={l.fullName} onChange={up("fullName")} /></Field>
        <Field label="Firm" htmlFor="lf" error={errors.firmName}><Input id="lf" value={l.firmName} onChange={up("firmName")} /></Field>
        <Field label="Email" htmlFor="le" error={errors.email}><Input id="le" type="email" value={l.email} onChange={up("email")} /></Field>
        <Field label="Phone" htmlFor="lp"><Input id="lp" value={l.phone} onChange={up("phone")} /></Field>
        <Field label="Interested in" htmlFor="lk"><Select id="lk" value={l.kind} onChange={up("kind")}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Firm size" htmlFor="ls"><Select id="ls" value={l.firmSize} onChange={up("firmSize")}><option value="">Not known</option>{["Just me", "2–5", "6–20", "21+"].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="Notes" htmlFor="lm"><Textarea id="lm" rows={3} value={l.message} onChange={up("message")} /></Field>
      </div>
    </Modal>
  );
}
