import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, KeyRound, ShieldCheck } from "lucide-react";
import { api, ApiError } from "@/lib/platform/api";
import { useCan, useMe } from "@/lib/platform/auth";
import { Button, Card, CardHeader, ErrorNote, Field, Input, Modal, Notice, PageHeader, Skeleton, Toggle, useToast } from "@/components/platform/ui";

type Settings = {
  leadNotifyEmails: string[]; supportEmail: string; foundingPlaces: number; foundingDiscountPercent: number; foundingDiscountMonths: number;
  trialDays: number; stripeFoundingCouponId: string; sendLeadAutoReply: boolean;
};
type Res = {
  settings: Settings;
  capabilities?: { firmPaymentHealth?: boolean };
  integrations: { stripe: boolean; stripeMode?: "test" | "live" | null; stripeWebhook: boolean; stripeTax: boolean; email: boolean; mailFrom: string; siteUrl: string; adminUrl: string };
};

export default function SettingsPage() {
  const can = useCan();
  const me = useMe();
  return (
    <>
      <PageHeader title="Settings" sub="Your account, platform defaults and connected services." />
      {me.mustEnable2fa && (
        <Notice tone="warn" className="mb-4">Your role requires two-step verification. Turn it on below to open the rest of the dashboard.</Notice>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Account />
        {can("billing:read") && !me.mustEnable2fa ? <Platform /> : <div />}
      </div>
    </>
  );
}

/** Your own name and sign-in email. Changing the email needs your current password. */
function Profile() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: me.name, email: me.email, password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const emailChanged = f.email.trim().toLowerCase() !== me.email;
  const save = useMutation({
    mutationFn: () => api("/auth/me", { method: "PATCH", body: { name: f.name, ...(emailChanged ? { email: f.email, password: f.password } : {}) } }),
    onSuccess: () => { setErrors({}); setF((x) => ({ ...x, password: "" })); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["overview"] }); toast(emailChanged ? "Email changed. Other devices are signed out." : "Name saved"); },
    onError: (e: ApiError) => setErrors({ ...e.fields, _: Object.keys(e.fields).length ? "" : e.message }),
  });
  return (
    <div className="mt-4 grid gap-4 border-t border-line pt-4">
      {me.emailDomainProblem && <Notice tone="warn">Your sign-in email isn't on the company domain. {me.emailDomainProblem}</Notice>}
      {errors._ && <p role="alert" className="text-sm text-rose-600">{errors._}</p>}
      <Field label="Full name" htmlFor="pn" error={errors.name}><Input id="pn" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Sign-in email" htmlFor="pe" error={errors.email}><Input id="pe" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      {emailChanged && <Field label="Current password" htmlFor="pp" hint="Needed to change your email." error={errors.password}><Input id="pp" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>}
      <div className="flex justify-end"><Button loading={save.isPending} disabled={!f.name.trim() || (f.name === me.name && !emailChanged) || (emailChanged && !f.password)} onClick={() => save.mutate()}>Save</Button></div>
    </div>
  );
}

function Platform() {
  const can = useCan();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["settings"], queryFn: () => api<Res>("/settings") });
  const [s, setS] = useState<Settings | null>(null);
  const [emails, setEmails] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { if (q.data) { setS(q.data.settings); setEmails(q.data.settings.leadNotifyEmails.join(", ")); } }, [q.data]);
  const save = useMutation({
    mutationFn: () => api("/settings", { method: "PUT", body: { ...s, leadNotifyEmails: emails.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean) } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); qc.invalidateQueries({ queryKey: ["overview"] }); setErrors({}); toast("Settings saved"); },
    onError: (e: ApiError) => setErrors(e.fields),
  });
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data || !s) return <Skeleton className="h-96" />;
  const i = q.data.integrations;
  const write = can("settings:write");
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Service settings" sub="These settings apply to the platform account. Delivery and payment status are checked separately." />
        <ul className="space-y-2.5 text-sm">
          <Svc ok={i.stripe} label={i.stripeMode ? `Stripe payments (${i.stripeMode} mode)` : "Stripe payments"} off="Add STRIPE_SECRET_KEY to turn on checkout links and the billing portal." />
          <Svc ok={i.stripeWebhook} label="Stripe updates (webhook)" off="Register the platform token at /webhooks/stripe/:endpointToken and set STRIPE_PLATFORM_WEBHOOK_SECRET to sync payments and cancellations." />
          <Svc ok={i.stripeTax} label="Stripe Tax" off="Off. Enable with STRIPE_TAX=true after configuring tax in Stripe." />
          <Svc ok={i.email} label={`Email (from ${i.mailFrom})`} off="Add SMTP settings so invitations, lead alerts and support replies are emailed." />
          {i.email && PERSONAL_MAIL.test(i.mailFrom) && <Svc ok={false} label="Sender address" off="Email goes out from a personal mailbox. Set MAIL_FROM and SMTP to an address on your company domain (with SPF and DKIM), so mail isn't marked as spam." />}
        </ul>
      </Card>
      {write && (
        <Card>
          <CardHeader title="Firm payment health" />
          {q.data.capabilities?.firmPaymentHealth === true ? (
            <FirmPaymentHealth />
          ) : (
            <Notice>Firm payment monitoring requires the shared-database platform service. This server only reports platform payment settings.</Notice>
          )}
        </Card>
      )}
      <Card>
        <CardHeader title="Platform defaults" sub={write ? undefined : "Only an owner can change these."} />
        <fieldset disabled={!write} className="grid gap-4 sm:grid-cols-2">
          <Field className="sm:col-span-2" label="Send new-lead alerts to" htmlFor="ln" hint="Separate several emails with commas." error={errors.leadNotifyEmails}><Input id="ln" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="sales@yourcompany.com" /></Field>
          <Field className="sm:col-span-2" label="Support email" htmlFor="se" hint="Gets new support tickets. Also shown on the website when no contact email is set." error={errors.supportEmail}><Input id="se" type="email" value={s.supportEmail} onChange={(e) => set("supportEmail", e.target.value)} /></Field>
          <Field label="Founding places" htmlFor="fp" hint="Total places offered. The website shows how many are left."><Input id="fp" type="number" min={0} value={s.foundingPlaces} onChange={(e) => set("foundingPlaces", Number(e.target.value))} /></Field>
          <Field label="Trial length (days)" htmlFor="td"><Input id="td" type="number" min={0} max={90} value={s.trialDays} onChange={(e) => set("trialDays", Number(e.target.value))} /></Field>
          <Field label="Founding discount (%)" htmlFor="fd"><Input id="fd" type="number" min={0} max={100} value={s.foundingDiscountPercent} onChange={(e) => set("foundingDiscountPercent", Number(e.target.value))} /></Field>
          <Field label="Discount lasts (months)" htmlFor="fm" hint="0 means forever."><Input id="fm" type="number" min={0} max={60} value={s.foundingDiscountMonths} onChange={(e) => set("foundingDiscountMonths", Number(e.target.value))} /></Field>
          <Field className="sm:col-span-2" label="Stripe coupon for founding firms (optional)" htmlFor="sc" hint="Leave empty and one is created from the discount above."><Input id="sc" value={s.stripeFoundingCouponId} onChange={(e) => set("stripeFoundingCouponId", e.target.value)} /></Field>
          <div className="sm:col-span-2"><Toggle checked={s.sendLeadAutoReply} onChange={(v) => set("sendLeadAutoReply", v)} label="Send an automatic reply to new leads" description="“We got your request and will reply within one business day.”" /></div>
        </fieldset>
        {write && <div className="mt-5 flex justify-end"><Button loading={save.isPending} onClick={() => save.mutate()}>Save settings</Button></div>}
      </Card>
    </div>
  );
}

const PERSONAL_MAIL = /@(gmail|googlemail|yahoo|outlook|hotmail|live|icloud|aol|proton(mail)?)\.[a-z.]+/i;

const Svc = ({ ok, label, off }: { ok: boolean; label: string; off: string }) => (
  <li className="flex gap-2.5">{ok ? <CheckCircle2 size={18} className="mt-px flex-none text-emerald-600" aria-hidden /> : <CircleAlert size={18} className="mt-px flex-none text-amber-600" aria-hidden />}
    <span><b>{label}</b><span className="block text-[12.5px] text-sub">{ok ? "Configured" : off}</span></span></li>
);

function Account() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [off, setOff] = useState(false);
  const [offPw, setOffPw] = useState("");
  const change = useMutation({
    mutationFn: () => { if (pw.next !== pw.confirm) throw new ApiError(400, "The new passwords don't match.", { confirm: ["Doesn't match"] }); return api("/auth/password", { method: "POST", body: { current: pw.current, next: pw.next } }); },
    onSuccess: () => { setPw({ current: "", next: "", confirm: "" }); setErrors({}); toast("Password changed. Other devices are signed out."); },
    onError: (e: ApiError) => setErrors({ ...e.fields, _: Object.keys(e.fields).length ? "" : e.message }),
  });
  const start = useMutation({ mutationFn: () => api<{ secret: string; qr: string }>("/auth/2fa/setup", { method: "POST" }), onSuccess: setSetup, onError: (e: Error) => toast(e.message, "error") });
  const enable = useMutation({
    mutationFn: () => api("/auth/2fa/enable", { method: "POST", body: { code } }),
    onSuccess: () => { setSetup(null); setCode(""); qc.invalidateQueries({ queryKey: ["me"] }); toast("Two-step verification is on"); },
  });
  const disable = useMutation({
    mutationFn: () => api("/auth/2fa/disable", { method: "POST", body: { password: offPw } }),
    onSuccess: () => { setOff(false); setOffPw(""); qc.invalidateQueries({ queryKey: ["me"] }); toast("Two-step verification is off"); },
  });
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Your account" sub={`${me.name} · ${me.email} · ${me.roleLabel}`} />
        <div className="flex items-start gap-3 rounded-2xl bg-cream p-4">
          <ShieldCheck size={22} className={me.totpEnabled ? "text-emerald-600" : "text-sub"} aria-hidden />
          <div className="flex-1"><p className="font-bold">Two-step verification is {me.totpEnabled ? "on" : "off"}</p><p className="text-[13px] text-sub">{me.totpEnabled ? "You enter a code from your authenticator app when you sign in." : me.twoFactorRequired ? "Required for your role: this dashboard controls billing and every firm's account." : "Strongly recommended: this dashboard controls billing and every firm's account."}</p></div>
          {me.totpEnabled ? (me.twoFactorRequired ? <span className="text-[12.5px] font-semibold text-sub">Required for your role</span> : <Button size="sm" variant="outline" onClick={() => setOff(true)}>Turn off</Button>) : <Button size="sm" loading={start.isPending} onClick={() => start.mutate()}>Turn on</Button>}
        </div>
        <Profile />
      </Card>
      <Card>
        <CardHeader title="Change password" />
        {errors._ && <p role="alert" className="mb-3 text-sm text-rose-600">{errors._}</p>}
        <div className="grid gap-4">
          <Field label="Current password" htmlFor="cp" error={errors.current}><Input id="cp" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
          <Field label="New password" htmlFor="np" hint="At least 12 characters, with letters and a number." error={errors.next}><Input id="np" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
          <Field label="Confirm new password" htmlFor="np2" error={errors.confirm}><Input id="np2" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
          <div className="flex justify-end"><Button icon={<KeyRound size={15} />} loading={change.isPending} disabled={!pw.current || !pw.next} onClick={() => change.mutate()}>Change password</Button></div>
        </div>
      </Card>
      <Modal open={!!setup} onClose={() => setSetup(null)} title="Turn on two-step verification" sub="Scan the code with Google Authenticator, 1Password, Authy or similar."
        footer={<><Button variant="outline" onClick={() => setSetup(null)}>Cancel</Button><Button loading={enable.isPending} disabled={code.length < 6} onClick={() => enable.mutate()}>Turn on</Button></>}>
        {setup && <div className="space-y-4">
          <img src={setup.qr} alt="QR code for your authenticator app" width={220} height={220} className="mx-auto rounded-xl border border-line" />
          <p className="text-center text-[12.5px] text-sub">Can't scan? Enter this key: <code className="select-all rounded bg-cream px-1.5 py-0.5 font-semibold text-ink">{setup.secret}</code></p>
          <Field label="6-digit code from the app" htmlFor="tc" error={enable.error ? (enable.error as Error).message : undefined}><Input id="tc" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center text-lg tracking-[.4em]" /></Field>
        </div>}
      </Modal>
      <Modal open={off} onClose={() => setOff(false)} title="Turn off two-step verification?" footer={<><Button variant="outline" onClick={() => setOff(false)}>Keep it on</Button><Button variant="danger" loading={disable.isPending} disabled={!offPw} onClick={() => disable.mutate()}>Turn off</Button></>}>
        <Notice tone="warn">Your account will only be protected by your password.</Notice>
        <Field className="mt-4" label="Your password" htmlFor="op" error={disable.error ? (disable.error as Error).message : undefined}><Input id="op" type="password" autoComplete="current-password" value={offPw} onChange={(e) => setOffPw(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}

type FirmHealth = {
  firm: string;
  environment: string | null;
  connection_type: string | null;
  card_status: string | null;
  payout_status: string | null;
  verified_at: string | null;
  last_event_at: string | null;
  state: string;
  pending: number;
  failed: number;
  discrepancies: number | null;
};

function FirmPaymentHealth() {
  const [page, setPage] = useState(1);
  const health = useQuery({
    queryKey: ["platform", "stripe-health", page],
    queryFn: ({ signal }) => api<FirmHealth[]>("/settings/stripe-health", { query: { page }, signal }),
    refetchInterval: 60_000,
  });
  return (
    <>
      <p className="mb-2 text-sm text-sub">Reconciliation checks outstanding firm payments, including payments older than 24 hours.</p>
      {health.error ? (
        <ErrorNote error={health.error} retry={() => void health.refetch()} />
      ) : !health.data ? (
        <Skeleton className="h-16" />
      ) : health.data.length === 0 ? (
        <p>{page === 1 ? "No firm Stripe accounts connected yet." : "No more accounts."}</p>
      ) : health.data.map((row, index) => (
        <div className="border-b py-2 text-sm" key={index}>
          <b>{row.firm}</b> · {row.environment || "No account"} · {row.state}
          {row.connection_type === "CONNECT" && (
            <p>Stripe Connect · Cards {row.card_status || "unverified"} · Payouts {row.payout_status || "unverified"}</p>
          )}
          {row.environment && <>
            <p>{row.pending} pending · {row.failed} failed ·{" "}
              {row.discrepancies === null ? "Awaiting reconciliation" : `${row.discrepancies} discrepancies`}</p>
            <p>Last checked {row.verified_at ? new Date(row.verified_at).toLocaleString() : "never"} · Last event{" "}
              {row.last_event_at ? new Date(row.last_event_at).toLocaleString() : "none"}</p>
          </>}
        </div>
      ))}
      {(page > 1 || health.data?.length === 25) && (
        <div className="mt-3 flex gap-2">
          <Button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Button disabled={health.data?.length !== 25} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </>
  );
}
