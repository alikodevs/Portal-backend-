import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, DollarSign, Users, Wallet } from "lucide-react";
import { salesApi } from "@/lib/platform/salesApi";
import { ApiError } from "@/lib/platform/api";
import { useMe } from "@/lib/platform/auth";
import { ago, money as formatCents, titleCase } from "@/lib/platform/format";
import SalesTeam from "./SalesTeam";
import type { SalesCommission, SalesProfile, SalesReferral, SalesStripeStatus } from "@/lib/platform/types";
import { Badge, Button, Card, CardHeader, Empty, ErrorNote, PageHeader, Skeleton, Stat, StatusBadge, Table, Td, Th, useToast } from "@/components/platform/ui";

type Envelope<T> = { success?: boolean; data?: T };

function unwrap<T>(value: Envelope<T> | T): T {
  return (value && typeof value === "object" && "data" in value && value.data !== undefined ? value.data : value) as T;
}

export default function SalesDashboard() {
  const me = useMe();
  return me.role === "SALES" ? <PersonalSales /> : <SalesTeam />;
}

// The subscription server returns commission amounts in dollars.
const money = (amount: number) => formatCents(Math.round(amount * 100), true);

function PersonalSales() {
  const qc = useQueryClient();
  const toast = useToast();
  const profileQ = useQuery({ queryKey: ["sales", "profile"], queryFn: async () => unwrap(await salesApi<Envelope<SalesProfile>>("/me")), retry: false });
  const enabled = profileQ.isSuccess;
  const referralsQ = useQuery({ queryKey: ["sales", "referrals"], enabled, queryFn: async () => unwrap(await salesApi<Envelope<SalesReferral[]>>("/referrals")) });
  const commissionsQ = useQuery({ queryKey: ["sales", "commissions"], enabled, queryFn: async () => unwrap(await salesApi<Envelope<SalesCommission[]>>("/commissions")) });
  const stripeQ = useQuery({ queryKey: ["sales", "stripe"], enabled, queryFn: async () => unwrap(await salesApi<Envelope<SalesStripeStatus>>("/stripe/status")) });

  const regenerate = useMutation({
    mutationFn: () => salesApi<Envelope<SalesProfile>>("/referral-code/regenerate", { method: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["sales", "profile"] });
      toast("Referral code regenerated");
    },
  });
  const connectStripe = useMutation({
    mutationFn: () => salesApi<{ onboardingUrl?: string }>("/stripe/connect", { method: "POST", body: {} }),
    onSuccess: (result) => {
      if (result.onboardingUrl) window.location.assign(result.onboardingUrl);
      else toast("Stripe onboarding is not available yet");
    },
    onError: (error: Error) => toast(error.message || "Could not start payout setup"),
  });

  const profile = profileQ.data;
  const referrals = referralsQ.data ?? [];
  const commissions = commissionsQ.data ?? [];
  const pending = profile?.kpis.pendingCommission ?? commissions.filter((item) => ["PENDING", "APPROVED"].includes(item.status)).reduce((sum, item) => sum + Number(item.commissionAmount || 0), 0);

  if (profileQ.error instanceof ApiError && profileQ.error.status === 404 && profileQ.error.message === "Affiliate partner profile not found") {
    return <Card><Empty title="Sales profile pending" text="Ask your platform administrator to link an affiliate profile to this sales account." />
      <Button variant="outline" onClick={() => void profileQ.refetch()}>Check again</Button></Card>;
  }
  if (profileQ.error) return <ErrorNote error={profileQ.error} retry={() => profileQ.refetch()} />;

  return (
    <>
      <PageHeader title="Sales dashboard" sub="Track your referrals, conversions, commissions, and payout setup." actions={<Button variant="outline" onClick={() => void profileQ.refetch()}>Refresh</Button>} />
      {!profile ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[126px]" />)}</div> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Total referrals" value={profile.kpis.totalReferrals} foot={`${profile.kpis.convertedFirms} converted firms`} />
            <Stat label="Converted firms" value={profile.kpis.convertedFirms} foot={`${profile.commissionRate}% commission rate`} />
            <Stat label="Estimated monthly" value={money(profile.kpis.estimatedMonthlyCommission)} foot="From active subscriptions" />
            <Stat label="Pending commission" value={money(pending)} foot="Pending or approved" />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader title="Referral link" sub="Share this link to attribute new firm signups to your account." />
              <div className="flex flex-col gap-3 sm:flex-row">
                <input readOnly value={profile.referralLink} className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-cream px-3 text-sm" aria-label="Referral link" />
                <Button variant="outline" icon={<Copy size={15} />} onClick={() => { void navigator.clipboard?.writeText(profile.referralLink); toast("Referral link copied"); }}>Copy</Button>
                <Button variant="ghost" loading={regenerate.isPending} onClick={() => regenerate.mutate()}>Regenerate</Button>
              </div>
              <p className="mt-3 text-[13px] text-sub">Code <b className="text-ink">{profile.referralCode}</b> · {profile.payoutMode === "INSTANT_SPLIT" ? "Instant split" : "Admin approval"} payouts</p>
            </Card>
            <Card>
              <CardHeader title="Payout setup" sub={stripeQ.data?.mode === "test" ? "Stripe test mode uses test funds." : "Stripe Connect"} />
              {stripeQ.error ? <ErrorNote error={stripeQ.error} /> : !stripeQ.data ? <Skeleton className="h-16" /> :
                !stripeQ.data.mode ? <p className="text-sm text-sub">Ask the platform administrator to enable Stripe payouts.</p> :
                <div className="flex items-center gap-3 rounded-xl bg-cream p-3">
                  <Wallet size={20} className="text-flame" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold">{stripeQ.data.connected ? "Connected" : "Not connected"}</p>
                    <p className="text-[12.5px] text-sub">{stripeQ.data.payoutsEnabled ? "Payouts enabled" : "Complete onboarding to receive payouts"}</p>
                  </div>
                  {stripeQ.data.stripeOnboardingComplete ? <Badge tone="green" dot>Ready</Badge> :
                    <Button size="sm" loading={connectStripe.isPending} onClick={() => connectStripe.mutate()}>{stripeQ.data.connected ? "Resume setup" : "Connect Stripe"}</Button>}
                </div>}
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
            <Card pad={false}>
              <div className="p-5 pb-2"><CardHeader title="Referral pipeline" sub={`${referrals.length} referrals attributed to you`} /></div>
              {referrals.length === 0 ? <Empty icon={<Users size={20} />} title="No referrals yet" text="Your attributed leads and firms will appear here." /> : <Table><thead><tr><Th>Lead or firm</Th><Th>Status</Th><Th>Subscription</Th><Th>Commission</Th></tr></thead><tbody>{referrals.map((referral) => <tr key={referral.id}><Td><p className="font-semibold">{referral.firm?.name ?? referral.lead?.firmName ?? referral.lead?.fullName ?? "Unnamed referral"}</p><p className="text-[12px] text-sub">{referral.lead?.email ?? "Attributed referral"}</p></Td><Td><StatusBadge status={referral.firm ? "WON" : referral.status} /></Td><Td>{referral.subscription ? <><p className="font-medium">{referral.subscription.planName}</p><p className="text-[12px] text-sub">{money(referral.subscription.monthlyPrice)}/month</p></> : <span className="text-sub">Not subscribed</span>}</Td><Td>{referral.subscription ? money(referral.subscription.calculatedCommissionAmount) : "—"}</Td></tr>)}</tbody></Table>}
            </Card>
            <Card pad={false}>
              <div className="p-5 pb-2"><CardHeader title="Commission history" sub="Server-recorded commission events" /></div>
              {commissions.length === 0 ? <Empty icon={<DollarSign size={20} />} title="No commissions yet" /> : <div className="divide-y divide-line">{commissions.slice(0, 8).map((commission) => <div key={commission.id} className="flex items-center gap-3 px-5 py-3"><CheckCircle2 size={17} className="text-emerald-600" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{commission.firm?.name ?? "Referral commission"}</p><p className="text-[12px] text-sub">{titleCase(commission.status)} · {ago(commission.createdAt)}</p></div><b className="text-sm">{money(Number(commission.commissionAmount))}</b></div>)}</div>}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
