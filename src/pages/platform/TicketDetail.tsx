import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Send } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useCan, useMe } from "@/lib/platform/auth";
import { dateTime, titleCase } from "@/lib/platform/format";
import type { TeamMember, Ticket, TicketStatus } from "@/lib/platform/types";
import { Avatar, Button, Card, CardHeader, ErrorNote, Field, Input, PageHeader, Select, Skeleton, StatusBadge, Textarea, Toggle, useToast, cx } from "@/components/platform/ui";

export default function TicketDetail() {
  const { id = "" } = useParams();
  const can = useCan();
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["ticket", id], queryFn: () => api<Ticket>(`/support/${id}`) });
  const team = useQuery({ queryKey: ["team-directory"], queryFn: () => api<Pick<TeamMember, "id" | "name">[]>("/team/directory") });
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [after, setAfter] = useState<TicketStatus | "">("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["ticket", id] }); qc.invalidateQueries({ queryKey: ["tickets"] }); qc.invalidateQueries({ queryKey: ["overview"] }); };
  const patch = useMutation({ mutationFn: (b: Partial<Ticket>) => api(`/support/${id}`, { method: "PATCH", body: b }), onSuccess: () => { refresh(); toast("Ticket updated"); }, onError: (e: Error) => toast(e.message, "error") });
  const reply = useMutation({
    mutationFn: () => api<{ emailed: boolean; delivery?: string }>(`/support/${id}/messages`, { method: "POST", body: { body, internal, status: after || undefined } }),
    onSuccess: (r) => { setBody(""); setAfter(""); refresh(); toast(internal ? "Note added" : r.emailed ? "Reply sent by email" : r.delivery === "failed" ? "Reply saved. Email delivery failed." : r.delivery === "demo" ? "Reply saved. Demo addresses skip email." : "Reply saved. Email delivery is off."); },
    onError: (e: ApiError) => toast(e.message, "error"),
  });
  if (q.error) return <ErrorNote error={q.error} />;
  const t = q.data;
  if (!t) return <Skeleton className="h-96" />;
  const write = can("support:write");
  const assignees = team.data ?? (t.assignee ? [t.assignee] : [{ id: me.id, name: me.name }]);
  return (
    <>
      <PageHeader back={{ to: "/platform/support", label: "Support" }} title={<span className="flex flex-wrap items-center gap-3">#{t.number} {t.subject}<StatusBadge status={t.status} /></span>}
        sub={<>From {t.requesterName} ({t.requesterEmail}){t.firm && can("firms:read") && <> at <Link className="font-semibold text-flame hover:underline" to={`/platform/firms/${t.firm.id}`}>{t.firm.name}</Link></>}</>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <ol className="space-y-4">
            {t.messages?.map((m) => (
              <li key={m.id} className={cx("flex gap-3", !m.fromCustomer && !m.internal && "flex-row-reverse")}>
                <Avatar name={m.fromCustomer ? t.requesterName : m.author?.name ?? "Team"} size={32} tone={m.fromCustomer ? "navy" : "orange"} />
                <div className={cx("max-w-[80%] rounded-2xl px-4 py-3 text-sm", m.internal ? "border border-dashed border-amber-300 bg-amber-50" : m.fromCustomer ? "bg-cream" : "bg-navy text-white")}>
                  <p className={cx("mb-1 text-[12px]", m.fromCustomer || m.internal ? "text-sub" : "text-mist")}>
                    {m.internal && <Lock size={11} className="mr-1 inline" aria-hidden />}<b>{m.fromCustomer ? t.requesterName : m.author?.name ?? "Team"}</b>{m.internal ? " · internal note" : ""} · {dateTime(m.createdAt)}
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                </div>
              </li>
            ))}
          </ol>
          {write && (
            <form className="mt-6 space-y-3 border-t border-line pt-5" onSubmit={(e) => { e.preventDefault(); if (body.trim()) reply.mutate(); }}>
              <Textarea aria-label={internal ? "Internal note" : "Reply"} rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={internal ? "Only the team sees this" : `Reply to ${t.requesterName}`} className={internal ? "border-amber-300 bg-amber-50/50" : ""} />
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-64"><Toggle checked={internal} onChange={setInternal} label="Internal note" /></div>
                <Select aria-label="Status after sending" className="ml-auto w-56" value={after} onChange={(e) => setAfter(e.target.value as TicketStatus)}>
                  <option value="">{internal ? "Keep status" : "Then: waiting on customer"}</option><option value="OPEN">Then: keep open</option><option value="RESOLVED">Then: resolved</option>
                </Select>
                <Button type="submit" icon={<Send size={15} />} loading={reply.isPending} disabled={!body.trim()}>{internal ? "Add note" : "Send reply"}</Button>
              </div>
            </form>
          )}
        </Card>
        <Card>
          <CardHeader title="Details" />
          <div className="space-y-4">
            {write && <form onSubmit={e => {
              e.preventDefault();
              const subject = String(new FormData(e.currentTarget).get("subject")).trim();
              if (subject && subject !== t.subject) patch.mutate({ subject });
            }}>
              <Field label="Subject" htmlFor="ticket-subject"><Input key={t.subject} id="ticket-subject" name="subject" required maxLength={255} defaultValue={t.subject} /></Field>
              <Button type="submit" size="sm" variant="outline" className="mt-2" loading={patch.isPending}>Save subject</Button>
            </form>}
            <Field label="Status" htmlFor="ts"><Select id="ts" disabled={!write} value={t.status} onChange={(e) => patch.mutate({ status: e.target.value as TicketStatus })}>{["OPEN", "PENDING", "RESOLVED", "CLOSED"].map((s) => <option key={s} value={s}>{s === "PENDING" ? "Waiting on customer" : titleCase(s)}</option>)}</Select></Field>
            <Field label="Priority" htmlFor="tp"><Select id="tp" disabled={!write} value={t.priority} onChange={(e) => patch.mutate({ priority: e.target.value as Ticket["priority"] })}>{["LOW", "NORMAL", "HIGH", "URGENT"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Field>
            <Field label="Category" htmlFor="tc"><Select id="tc" disabled={!write} value={t.category} onChange={(e) => patch.mutate({ category: e.target.value as Ticket["category"] })}>{["BILLING", "TECHNICAL", "ONBOARDING", "ACCOUNT", "OTHER"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</Select></Field>
            <Field label="Assignee" htmlFor="ta"><Select id="ta" disabled={!write} value={t.assigneeId ?? ""} onChange={(e) => patch.mutate({ assigneeId: e.target.value || null })}><option value="">Unassigned</option>{assignees.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
          </div>
        </Card>
      </div>
    </>
  );
}
