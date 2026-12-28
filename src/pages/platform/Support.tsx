import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LifeBuoy, Plus } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useCan } from "@/lib/platform/auth";
import { ago, titleCase } from "@/lib/platform/format";
import type { Ticket } from "@/lib/platform/types";
import { loadFirms } from "@/lib/platform/catalog";
import { Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, SearchInput, Select, Skeleton, StatusBadge, Table, Td, Textarea, Th, useToast, cx } from "@/components/platform/ui";

const VIEWS: [string, string][] = [["OPEN,PENDING", "Needs action"], ["OPEN", "Open"], ["PENDING", "Waiting on customer"], ["RESOLVED,CLOSED", "Done"], ["", "All"]];

export default function Support() {
  const state = useListState({ updatedAt: "Last updated", createdAt: "Opened", number: "Ticket number", subject: "Subject", status: "Status" });
  const can = useCan();
  const status = state.params.get("status") ?? "OPEN,PENDING";
  const priority = state.params.get("priority") ?? "";
  const [creating, setCreating] = useState(false);
  const list = usePagedList<Ticket>("tickets", "/support", state, { status, priority });
  return (
    <>
      <PageHeader title="Support" sub="Questions and problems from firms. Replies are emailed to the person who asked."
        actions={can("support:write") && <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>New ticket</Button>} />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="flex flex-wrap gap-1">{VIEWS.map(([k, l]) => <button key={l} onClick={() => state.change({ status: k })} className={cx("rounded-full px-3 py-1.5 text-[13px] font-semibold", status === k ? "bg-navy text-white" : "text-sub hover:bg-cream")}>{l}</button>)}</div>
          <SearchInput className="ml-auto w-full sm:w-64" value={state.search} onChange={state.setSearch} placeholder="Subject or requester" />
          <Select className="w-auto" value={priority} aria-label="Priority" onChange={e => state.change({ priority: e.target.value })}>
            <option value="">All priorities</option><option value="HIGH,URGENT">High and urgent</option>
            {["URGENT", "HIGH", "NORMAL", "LOW"].map(p => <option key={p} value={p}>{titleCase(p)}</option>)}
          </Select>
          <ListControls state={state} />
        </div>
        {list.error ? <div className="p-4"><ErrorNote error={list.error} /></div> : !list.data ? <div className="p-4"><Skeleton className="h-40" /></div>
          : list.data.items.length === 0 ? <Empty icon={<LifeBuoy size={22} />} title="Nothing here" text="No tickets in this view." /> : (
            <>
              <Table>
                <thead><tr><Th>Ticket</Th><Th>Firm</Th><Th>Category</Th><Th>Priority</Th><Th>Status</Th><Th>Assignee</Th><Th>Updated</Th></tr></thead>
                <tbody>
                  {list.data.items.map((t) => (
                    <tr key={t.id} className="hover:bg-cream/60">
                      <Td><Link to={`/platform/support/${t.id}`} className="font-semibold hover:text-flame">#{t.number} {t.subject}</Link><span className="block text-[12.5px] text-sub">{t.requesterName} · {t.requesterEmail}</span></Td>
                      <Td>{t.firm && can("firms:read") ? <Link to={`/platform/firms/${t.firm.id}`} className="hover:text-flame">{t.firm.name}</Link> : t.firm?.name ?? <span className="text-sub">—</span>}</Td>
                      <Td>{titleCase(t.category)}</Td>
                      <Td><StatusBadge status={t.priority} /></Td>
                      <Td><StatusBadge status={t.status} /></Td>
                      <Td className="text-sub">{t.assignee?.name ?? "Unassigned"}</Td>
                      <Td className="text-sub">{ago(t.updatedAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <ListFooter state={state} total={list.data.total} />
            </>
          )}
      </Card>
      {creating && <NewTicket onClose={() => setCreating(false)} />}
    </>
  );
}

function NewTicket({ onClose }: { onClose: () => void }) {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const firms = useQuery({ queryKey: ["firms", "all-lite"], enabled: can("firms:read"), queryFn: () => loadFirms({ pageSize: 200, sort: "name" }) });
  const [t, setT] = useState({ firmId: "", requesterName: "", requesterEmail: "", subject: "", body: "", priority: "NORMAL", category: "OTHER" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api<Ticket>("/support", { method: "POST", body: { ...t, firmId: t.firmId || null } }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["tickets"] }); toast(`Ticket #${r.number} opened`); nav(`/platform/support/${r.id}`); }, onError: (e: ApiError) => setErrors(e.fields),
  });
  const up = (k: keyof typeof t) => (e: { target: { value: string } }) => setT({ ...t, [k]: e.target.value });
  const pickFirm = (id: string) => {
    const f = firms.data?.items.find((x) => x.id === id);
    setT({ ...t, firmId: id, requesterName: t.requesterName || f?.ownerName || "", requesterEmail: t.requesterEmail || f?.ownerEmail || "" });
  };
  return (
    <Modal open onClose={onClose} wide title="New ticket" sub="For a request that came by phone or chat." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Open ticket</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Firm" htmlFor="tf"><Select id="tf" value={t.firmId} onChange={(e) => pickFirm(e.target.value)}><option value="">Not linked to a firm</option>{firms.data?.items.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</Select></Field>
        <Field label="Requester name" htmlFor="tn" error={errors.requesterName}><Input id="tn" value={t.requesterName} onChange={up("requesterName")} /></Field>
        <Field label="Requester email" htmlFor="te" error={errors.requesterEmail}><Input id="te" type="email" value={t.requesterEmail} onChange={up("requesterEmail")} /></Field>
        <Field className="sm:col-span-2" label="Subject" htmlFor="ts" error={errors.subject}><Input id="ts" value={t.subject} onChange={up("subject")} /></Field>
        <Field label="Category" htmlFor="tc"><Select id="tc" value={t.category} onChange={up("category")}>{["BILLING", "TECHNICAL", "ONBOARDING", "ACCOUNT", "OTHER"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></Field>
        <Field label="Priority" htmlFor="tp"><Select id="tp" value={t.priority} onChange={up("priority")}>{["LOW", "NORMAL", "HIGH", "URGENT"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select></Field>
        <Field className="sm:col-span-2" label="What they said" htmlFor="tb" error={errors.body}><Textarea id="tb" rows={5} value={t.body} onChange={up("body")} /></Field>
      </div>
    </Modal>
  );
}
