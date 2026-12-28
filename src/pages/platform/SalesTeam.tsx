import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/lib/platform/api";
import { titleCase } from "@/lib/platform/format";
import { useCan } from "@/lib/platform/auth";
import { Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Skeleton, Stat, StatusBadge, Table, Td, Th, useToast } from "@/components/platform/ui";

type Partner = {
  id: string;
  adminUser: { fullName: string; email: string };
  status: string;
  commissionRate: number | string;
  payoutMode: string;
  _count: { referrals: number };
};

type Commission = {
  id: string;
  affiliate: { adminUser: { fullName: string }; stripeOnboardingComplete: boolean };
  firm: { name: string };
  status: string;
  commissionAmount: string | number;
};
type SalesApplication = { id: string; fullName: string; email: string; createdAt: string };

function PartnerSettings({ partner, rate, close }: { partner?: Partner; rate: number; close: () => void }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(String(rate));
  const [mode, setMode] = useState(partner?.payoutMode ?? "ADMIN_APPROVAL");
  const [status, setStatus] = useState(partner?.status ?? "ACTIVE");
  const save = useMutation({
    mutationFn: () => partner
      ? api("/affiliates/" + partner.id, { method: "PATCH", body: { commission_rate: Number(value), payout_mode: mode, status } })
      : api("/affiliates/settings/commission", { method: "PUT", body: { default_commission_rate: Number(value) } }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["platform"] }); close(); },
  });
  return (
    <Modal open title={partner?.adminUser.fullName ?? "Default commission for new sales partners"} onClose={close}
      footer={<Button loading={save.isPending} type="submit" form="partner-settings">Save changes</Button>}>
      <form id="partner-settings" className="space-y-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
        {save.error && <ErrorNote error={save.error} />}
        <Field label="Commission rate (%)" htmlFor="partner-rate">
          <Input id="partner-rate" type="number" min={0} max={100} step={0.01} required value={value} onChange={e => setValue(e.target.value)} />
        </Field>
        {partner && <>
          <Field label="Partner status" htmlFor="partner-status"><Select id="partner-status" value={status} onChange={e => setStatus(e.target.value)}>
            <option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option>
          </Select></Field>
          <Field label="Payout mode" htmlFor="partner-mode"><Select id="partner-mode" value={mode} onChange={e => setMode(e.target.value)}>
            <option value="ADMIN_APPROVAL">Admin approval</option><option value="INSTANT_SPLIT">Automatic Stripe transfer on payment</option>
          </Select></Field>
        </>}
      </form>
    </Modal>
  );
}

export default function SalesTeam() {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState<Partner | "default" | null>(null);
  const commissions = useQuery({ queryKey: ["platform", "commissions"], queryFn: () => api<{ data: Commission[]; defaultRate: number; stripeMode: "test" | "live" | null }>("/commissions") });
  const update = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) => api(`/commissions/${id}/${action}`, { method: action === "reverse" ? "POST" : "PATCH" }),
    onSuccess: () => { void commissions.refetch(); toast("Commission updated"); },
    onError: (error: Error) => toast(error.message, "error"),
  });
  const team = useQuery({
    queryKey: ["platform", "affiliates"],
    queryFn: async () => {
      const result = await api<{ data: Partner[] }>("/affiliates");
      if (!Array.isArray(result?.data)) throw new Error("The sales team response is incomplete.");
      return result.data;
    },
  });
  const applications = useQuery({
    queryKey: ["platform", "sales-applications"],
    queryFn: () => api<{ items: SalesApplication[] }>("/sales-registrations"),
    enabled: can("manage_affiliates"),
  });
  const review = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "reject" }) =>
      api(`/sales-registrations/${id}/${action}`, { method: "POST", body: action === "reject" ? { rejection_reason: "Not approved by platform administrator." } : {} }),
    onSuccess: () => {
      void applications.refetch();
      void team.refetch();
      toast("Sales application updated");
    },
    onError: (error: Error) => toast(error.message, "error"),
  });
  const partners = team.data;
  return (
    <>
      <PageHeader title="Sales team" sub="Referral activity and commission settings for your sales partners."
        actions={<>
          {can("team:manage") && <Link className="text-sm font-semibold text-flame" to="/platform/team">Invite sales partner</Link>}
          {commissions.data && <Button variant="outline" onClick={() => setEditing("default")}>Default rate {commissions.data.defaultRate}%</Button>}
          <Button variant="outline" loading={team.isFetching} onClick={() => void qc.invalidateQueries({ queryKey: ["platform"] })}>Refresh</Button>
        </>} />
      {team.error ? <ErrorNote error={team.error} retry={() => team.refetch()} /> : !partners ? <Skeleton className="h-48" /> : (
        <>
          {can("manage_affiliates") && <Card className="mb-4" pad={false}>
            <div className="border-b border-line px-5 py-4"><h2 className="font-bold">Pending applications</h2><p className="mt-1 text-[13px] text-sub">Approve an application to create its SALES account and affiliate profile.</p></div>
            {applications.error ? <div className="p-4"><ErrorNote error={applications.error} retry={() => applications.refetch()} /></div> : !applications.data ? <div className="p-4"><Skeleton className="h-16" /></div> : !applications.data.items.length ? <Empty title="No pending applications" /> :
              <Table><thead><tr><Th>Applicant</Th><Th>Applied</Th><Th /></tr></thead><tbody>{applications.data.items.map(app => <tr key={app.id}><Td><b className="block">{app.fullName}</b><span className="text-[12.5px] text-sub">{app.email}</span></Td><Td className="text-sub">{new Date(app.createdAt).toLocaleDateString()}</Td><Td className="text-right"><Button size="sm" loading={review.isPending && review.variables?.id === app.id && review.variables.action === "approve"} onClick={() => review.mutate({ id: app.id, action: "approve" })}>Approve</Button><Button size="sm" variant="outline" className="ml-2" disabled={review.isPending} onClick={() => review.mutate({ id: app.id, action: "reject" })}>Reject</Button></Td></tr>)}</tbody></Table>}
          </Card>}
          <div className="mb-4 grid gap-4 sm:grid-cols-3">
            <Stat label="Sales partners" value={partners.length} />
            <Stat label="Active partners" value={partners.filter((p) => p.status === "ACTIVE").length} />
            <Stat label="Total referrals" value={partners.reduce((total, p) => total + p._count.referrals, 0)} />
          </div>
          <Card pad={false}>
            {partners.length === 0 ? <Empty title="No sales partners yet" text="Partners will appear here when their affiliate accounts are created." /> : (
              <Table>
                <thead><tr><Th>Partner</Th><Th>Status</Th><Th>Referrals</Th><Th>Commission rate</Th><Th>Payout mode</Th><Th /></tr></thead>
                <tbody>{partners.map((partner) => (
                  <tr key={partner.id}>
                    <Td><b className="block">{partner.adminUser.fullName}</b>{partner.adminUser.email}</Td>
                    <Td><StatusBadge status={partner.status} /></Td>
                    <Td>{partner._count.referrals}</Td>
                    <Td>{partner.commissionRate}%</Td>
                    <Td>{titleCase(partner.payoutMode)}</Td>
                    <Td><Button size="sm" variant="outline" onClick={() => setEditing(partner)}>Edit</Button></Td>
                  </tr>
                ))}</tbody>
              </Table>
            )}
          </Card>
        </>
      )}
      <Card className="mt-4">
        <h2 className="font-bold">Commissions</h2>
        {commissions.data && commissions.data.stripeMode !== "live" && <p className="mt-2 text-sm text-sub">
          {commissions.data.stripeMode === "test" ? "Stripe test mode is active. Transfers use test funds." : "Stripe payouts are disabled until the platform administrator configures Stripe."}
        </p>}
        {commissions.error ? <ErrorNote error={commissions.error} /> : !commissions.data ? <Skeleton className="h-20" /> :
          !commissions.data.data.length ? <Empty title="No commissions yet" text="Commissions appear after verified payments on referred subscriptions." /> :
          commissions.data.data.map(c => <div key={c.id} className="flex flex-wrap items-center gap-4 border-b border-line py-3 text-sm">
            <span className="flex-1">{c.affiliate.adminUser.fullName} · {c.firm.name}</span>
            <b>${Number(c.commissionAmount).toFixed(2)}</b><StatusBadge status={c.status} />
            {c.status === "PENDING" && <Button size="sm" disabled={update.isPending} onClick={() => update.mutate({ id:c.id, action:"approve" })}>Approve</Button>}
            {c.status === "APPROVED" && <Button size="sm" disabled={update.isPending || !commissions.data?.stripeMode || !c.affiliate.stripeOnboardingComplete} onClick={() => {
              if (window.confirm(`Transfer $${c.commissionAmount} to ${c.affiliate.adminUser.fullName} through Stripe?`)) update.mutate({ id:c.id, action:"pay" });
            }}>Pay with Stripe</Button>}
            {c.status !== "REVERSED" && <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => {
              if (window.confirm("Reverse this commission and any associated Stripe transfer?")) update.mutate({ id:c.id, action:"reverse" });
            }}>Reverse</Button>}
          </div>)}
      </Card>
      {editing && <PartnerSettings partner={editing === "default" ? undefined : editing}
        rate={editing === "default" ? commissions.data?.defaultRate ?? 0 : Number(editing.commissionRate)} close={() => setEditing(null)} />}
    </>
  );
}
