import { ListControls, ListFooter } from "@/components/platform/ListControls";
import { useListState, usePagedList } from "@/lib/platform/usePlatformList";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, ShieldCheck, UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useMe } from "@/lib/platform/auth";
import { ago, date } from "@/lib/platform/format";
import type { Role, TeamMember } from "@/lib/platform/types";
import { Avatar, Badge, Button, Card, ErrorNote, Field, Input, Modal, Notice, PageHeader, SearchInput, Select, Skeleton, StatusBadge, Table, Td, Th, useToast } from "@/components/platform/ui";

const ROLES: { key: Role; label: string; text: string }[] = [
  { key: "OWNER", label: "Owner", text: "Everything, including platform settings and other owners." },
  { key: "ADMIN", label: "Admin", text: "Everything except platform settings." },
  { key: "SALES", label: "Sales", text: "Personal referrals, commissions and payout setup." },
  { key: "SUPPORT", label: "Support", text: "Support tickets and firm users." },
  { key: "FINANCE", label: "Finance", text: "Billing, invoices and plans." },
  { key: "CONTENT", label: "Content editor", text: "Website content and publishing." },
];

type Invitation = {
  inviteUrl: string;
  emailed: boolean;
  delivery?: "sent" | "disabled" | "failed" | "demo";
};
type InvitationLink = Invitation & { email: string };

function invitationMessage(link: InvitationLink) {
  if (link.emailed) return `Invitation sent to ${link.email}. The link works once and expires in 7 days.`;
  const reason = link.delivery === "failed" ? "Email delivery failed."
    : link.delivery === "demo" ? "Email is skipped for demo addresses."
    : "Email delivery is off.";
  return `${reason} Share this single-use link privately with ${link.email}. It expires in 7 days.`;
}

export default function Team() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const state = useListState({ fullName: "Name", createdAt: "Date added", role: "Role", lastLoginAt: "Last sign-in", inviteExpires: "Invite expiry" }, "asc");
  const status = state.params.get("status") ?? "";
  const q = usePagedList<TeamMember>("team", "/team", state, { status });
  const protectedAccount = (m: TeamMember) => m.id === me.id || m.role === "PLATFORM_ADMIN" || (m.role === "OWNER" && me.role !== "OWNER");
  const [inviting, setInviting] = useState(false);
  const [link, setLink] = useState<InvitationLink | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["team"] }); qc.invalidateQueries({ queryKey: ["team-directory"] }); };
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<TeamMember> }) => api(`/team/${id}`, { method: "PATCH", body }),
    onSuccess: () => { refresh(); toast("Saved. They'll need to sign in again."); }, onError: (e: Error) => toast(e.message, "error"),
  });
  const reinvite = useMutation({
    mutationFn: (m: TeamMember) => api<Invitation>(`/team/${m.id}/reinvite`, { method: "POST" }),
    onSuccess: (r, member) => { refresh(); setLink({ ...r, email: member.email }); },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/team/${id}/revoke-invite`, { method: "POST" }),
    onSuccess: () => { refresh(); setLink(null); toast("Invitation revoked"); },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const reset2fa = useMutation({ mutationFn: (id: string) => api(`/team/${id}/reset-2fa`, { method: "POST" }), onSuccess: () => { refresh(); toast("Two-step verification reset"); } });
  return (
    <>
      <PageHeader title="Team" sub="People who can sign in to this dashboard, and what each role can do."
        actions={<Button icon={<UserPlus size={16} />} onClick={() => setInviting(true)}>Invite</Button>} />
      <Card pad={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <SearchInput value={state.search} onChange={state.setSearch} placeholder="Search name or email" />
          <Select aria-label="Account status" className="w-auto" value={status} onChange={e => state.change({ status: e.target.value })}>
            <option value="">All statuses</option><option value="ACTIVE">Active</option>
            <option value="INVITED">Invited</option><option value="REVOKED">Revoked</option><option value="DISABLED">Disabled</option>
          </Select>
          <ListControls state={state} />
        </div>
        {q.error ? <div className="p-4"><ErrorNote error={q.error} /></div> : !q.data ? <div className="p-4"><Skeleton className="h-40" /></div> : (
          <><Table>
            <thead><tr><Th>Person</Th><Th>Role</Th><Th>Status</Th><Th>Two-step</Th><Th>Last sign-in</Th><Th /></tr></thead>
            <tbody>
              {q.data.items.map((m) => (
                <tr key={m.id}>
                  <Td><div className="flex items-center gap-3"><Avatar name={m.name} size={32} tone={m.id === me.id ? "orange" : "navy"} /><div><b className="block">{m.name}{m.id === me.id && <span className="ml-1.5 text-[12px] font-normal text-sub">(you)</span>}</b><span className="text-[12.5px] text-sub">{m.email}</span></div></div></Td>
                  <Td>
                    <Select aria-label={`Role for ${m.name}`} className="h-9 w-40" disabled={protectedAccount(m) || patch.isPending} value={m.role}
                      onChange={(e) => patch.mutate({ id: m.id, body: { role: e.target.value as Role } })}>
                      {m.role === "PLATFORM_ADMIN" && <option value="PLATFORM_ADMIN">Platform admin</option>}
                      {ROLES.filter((r) => r.key !== "OWNER" || me.role === "OWNER" || m.role === "OWNER").map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                    </Select>
                  </Td>
                  <Td>{m.status === "INVITED" && !m.inviteExpires ? <Badge>Revoked</Badge> : <StatusBadge status={m.status} />}{m.status === "INVITED" && m.inviteExpires && <span className="block text-[12px] text-sub">expires {date(m.inviteExpires)}</span>}</Td>
                  <Td>{m.totpEnabled ? <Badge tone="green"><ShieldCheck size={12} aria-hidden />On</Badge> : <Badge>Off</Badge>}</Td>
                  <Td className="text-sub">{ago(m.lastLoginAt)}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      {!protectedAccount(m) && m.status === "INVITED" && m.inviteExpires && <Button size="sm" variant="ghost" disabled={revoke.isPending || reinvite.isPending} onClick={() => {
                        if (window.confirm(`Revoke the invitation to ${m.email}? The link will stop working immediately.`)) revoke.mutate(m.id);
                      }}>Revoke</Button>}
                      {!protectedAccount(m) && m.status === "INVITED" && <Button size="sm" variant="ghost" disabled={reinvite.isPending || revoke.isPending} loading={reinvite.isPending && reinvite.variables?.id === m.id} onClick={() => reinvite.mutate(m)}>{m.inviteExpires ? "Resend invitation" : "Reissue invitation"}</Button>}
                      {m.totpEnabled && !protectedAccount(m) && <Button size="sm" variant="ghost" onClick={() => reset2fa.mutate(m.id)}>Reset two-step</Button>}
                      {!protectedAccount(m) && m.status !== "INVITED" && (
                        <Button size="sm" variant="ghost" className={m.status === "ACTIVE" ? "text-rose-600" : ""} onClick={() => patch.mutate({ id: m.id, body: { status: m.status === "ACTIVE" ? "DISABLED" : "ACTIVE" } })}>
                          {m.status === "ACTIVE" ? "Turn off access" : "Turn on access"}
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table><ListFooter state={state} total={q.data.total} /></>
        )}
      </Card>
      <Card className="mt-4">
        <h2 className="mb-3 text-[15px] font-bold">What each role can do</h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ROLES.map((r) => <div key={r.key} className="rounded-xl bg-cream p-3"><dt className="text-sm font-bold">{r.label}</dt><dd className="mt-0.5 text-[13px] text-sub">{r.text}</dd></div>)}</dl>
      </Card>
      {inviting && <Invite onClose={() => setInviting(false)} onDone={(r) => { refresh(); setLink(r); }} />}
      <Modal open={!!link} onClose={() => setLink(null)} title="Invitation ready" footer={<Button onClick={() => setLink(null)}>Done</Button>}>
        {link && <div className="space-y-3">
          <Notice tone={link.emailed ? "ok" : "warn"}>{invitationMessage(link)}</Notice>
          {/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(link.inviteUrl) &&
            <Notice tone="warn">This link only opens on this computer. Set a reachable platform URL before inviting remote teammates.</Notice>}
          <div className="flex gap-2"><Input readOnly value={link.inviteUrl} aria-label="Invitation link" onFocus={(e) => e.target.select()} />
            <Button variant="outline" icon={<Copy size={15} />} onClick={async () => { try { await navigator.clipboard.writeText(link.inviteUrl); toast("Copied"); } catch { toast("Select the link and copy it manually.", "error"); } }}>Copy</Button></div>
        </div>}
      </Modal>
    </>
  );
}

function Invite({ onClose, onDone }: { onClose: () => void; onDone: (r: InvitationLink) => void }) {
  const me = useMe();
  const [v, setV] = useState({ name: "", email: "", role: "SUPPORT" as Role });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api<Invitation>("/team", { method: "POST", body: v }),
    onSuccess: (r) => { onClose(); onDone({ ...r, email: v.email }); }, onError: (e: ApiError) => setErrors(e.fields),
  });
  return (
    <Modal open onClose={onClose} title="Invite a teammate" sub="They get a link to set their password."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={m.isPending} onClick={() => m.mutate()}>Send invitation</Button></>}>
      <div className="grid gap-4">
        <Field label="Name" htmlFor="in" error={errors.name}><Input id="in" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Email" htmlFor="ie" error={errors.email}><Input id="ie" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
        <Field label="Role" htmlFor="ir" hint={ROLES.find((r) => r.key === v.role)?.text}>
          <Select id="ir" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>{ROLES.filter((r) => r.key !== "OWNER" || me.role === "OWNER").map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</Select>
        </Field>
        {m.error && !Object.keys(errors).length && <p role="alert" className="text-sm text-rose-600">{(m.error as Error).message}</p>}
      </div>
    </Modal>
  );
}
