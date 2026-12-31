import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { StripeConnectInstance } from '@stripe/connect-js/pure';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api, { ApiError } from '@/shared/api';
import { rememberConnectSession } from '@/lib/connectSession';
import { StripeRequirements, type Checklist } from './StripeRequirements';

export type ConnectSetup = {
  available: boolean;
  webhookReady: boolean;
  localCli?: boolean;
  checks?: { publishableKey: boolean; serverKey: boolean; origin: boolean; signingSecret: boolean };
};
export type ConnectedAccount = {
  status: string;
  version?: number;
  card_status?: string;
  payout_status?: string;
  requirements_status?: string;
  verified_at?: string;
};
type Session = { publishableKey: string; clientSecret: string; grant?: string; trace: string };
type AccountCheck = { status: string; version: number; checklist: Checklist | null };
const endpoint = '/payments/stripe/connect/';
const session = (body: { code: string } | { grant: string }) =>
  api.post<Session>(endpoint + 'session', body, { skipAuthRefresh: true });

const loadErrors = {
  authentication_error: 'Stripe sign-in failed. Allow pop-ups for this site, then reopen Stripe in a regular browser tab and finish sign-in in the Stripe window.',
  account_session_create_error: 'Stripe could not renew your session. Reopen it with a fresh payment code.',
  api_connection_error: 'Stripe could not connect. Check your network and retry.',
  invalid_request_error: 'Stripe rejected the setup request. Ask the platform administrator to check the sandbox configuration.',
  rate_limit_error: 'Stripe received too many requests. Wait a moment and try again.',
  render_error: 'Stripe could not display the form. Check browser extensions or try another browser.',
  api_error: 'Stripe could not load. Reopen with a fresh payment code.',
};

export function FirmConnect({
  setup,
  account,
  enrolled,
  reload,
}: {
  setup: ConnectSetup;
  account?: ConnectedAccount;
  enrolled: boolean;
  reload: () => Promise<void>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<StripeConnectInstance>();
  const stopRenewal = useRef<() => void>();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastCheck, setLastCheck] = useState<AccountCheck>();
  const checklist = enrolled && account?.version !== undefined && account.version === lastCheck?.version
    ? lastCheck.checklist : null;
  const pending = account?.status === 'PENDING';
  const active = account?.status === 'ACTIVE';
  const ready = setup.available && setup.webhookReady && active;
  const disconnected = account?.status === 'DISCONNECTED';

  function dispose() {
    stopRenewal.current?.();
    stopRenewal.current = undefined;
    instance.current = undefined;
    host.current?.replaceChildren();
  }
  useEffect(() => dispose, []);

  const refresh = useCallback(async () => {
    dispose();
    setOpen(false);
    setBusy(true);
    setError('');
    try {
      setLastCheck(undefined);
      const result = await api.post<AccountCheck>(endpoint + 'refresh', {});
      setLastCheck(result);
      setNotice('Stripe checked the account. Review the current status below.');
    } catch (err) {
      setNotice('');
      setError(err instanceof Error ? err.message : 'Unable to verify this account.');
    } finally {
      await reload();
      setBusy(false);
    }
  }, [reload]);

  useEffect(() => {
    if (!account || !enrolled) return;
    const url = new URL(window.location.href);
    const action = url.searchParams.get('stripeOnboarding');
    if (action !== 'return' && action !== 'expired') return;
    url.searchParams.delete('stripeOnboarding');
    window.history.replaceState(window.history.state, '', url);
    if (action === 'expired') {
      setNotice('Your Stripe link expired or was already used. Enter a new payment code and choose Continue on Stripe.');
    } else {
      // The redirect is only a prompt to recheck the account on the server.
      void refresh();
    }
  }, [account, enrolled, refresh]);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hosted = pending && (open || (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'hosted');
    if (busy || (open && !hosted)) return;
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code'));
    form.reset();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (hosted) {
        dispose();
        setOpen(false);
        const { url } = await api.post<{ url: string }>(endpoint + 'hosted', { code }, { skipAuthRefresh: true });
        if (!host.current) return;
        if (!/^https:\/\/(accounts|connect)\.stripe\.com\//.test(url)) throw new Error('Invalid onboarding destination');
        window.location.assign(url);
        return;
      }
      const { loadConnectAndInitialize } = await import('@stripe/connect-js/pure');
      if (!host.current) return;
      const initial = await session({ code });
      if (!host.current) return;
      let trace = initial.trace;
      let grant = initial.grant;
      let first: string | undefined = initial.clientSecret;
      stopRenewal.current = () => { first = undefined; grant = undefined; };
      const component = active ? 'account-management' : 'account-onboarding';
      console.info('[StripeConnect]', { stage: 'session.received', component, trace });
      const stripe = loadConnectAndInitialize({
        publishableKey: initial.publishableKey,
        fetchClientSecret: async () => {
          if (first) {
            const secret = first;
            first = undefined;
            return secret;
          }
          if (!grant || instance.current !== stripe) throw new Error('Stripe session closed');
          const renewed = await session({ grant });
          if (instance.current !== stripe) throw new Error('Stripe session closed');
          trace = renewed.trace;
          console.info('[StripeConnect]', { stage: 'session.renewed', component, trace });
          return renewed.clientSecret;
        },
      });
      instance.current = stripe;
      rememberConnectSession(stripe);
      const panel = stripe.create(component);
      const failed = (source: string, reason: keyof typeof loadErrors) => {
        if (instance.current !== stripe) return;
        // The SDK message can contain sensitive details. Only report known categories.
        const type = Object.prototype.hasOwnProperty.call(loadErrors, reason) ? reason : 'api_error';
        const diagnostic = { component: source, type, trace };
        console.warn('[StripeConnect]', diagnostic);
        void api.post(endpoint + 'load-error', diagnostic, { skipAuthRefresh: true }).catch(() => undefined);
        setError(loadErrors[type] + (trace ? ' Reference ' + trace : ''));
        if (source === 'notification-banner') return;
        dispose();
        setOpen(false);
      };
      panel.setOnLoadError(({ error }) => failed(component, error.type));
      panel.setOnLoaderStart(() => console.info('[StripeConnect]', { stage: 'panel.loading', component, trace }));
      if ('setOnExit' in panel) panel.setOnExit(() => {
        if (instance.current === stripe) void refresh();
      });
      // The notification banner can also initiate onboarding. Use one sign-in surface at a time.
      if (active) {
        const banner = stripe.create('notification-banner');
        banner.setOnLoadError(({ error }) => failed('notification-banner', error.type));
        host.current.replaceChildren(banner, panel);
      } else {
        host.current.replaceChildren(panel);
      }
      setOpen(true);
    } catch (err) {
      dispose();
      console.warn('[StripeConnect]', { stage: 'session.open_failed', status: err instanceof ApiError ? err.status : undefined });
      setError(err instanceof ApiError ? err.message : 'Could not open Stripe. Check your connection and try again.');
    } finally {
      await reload();
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <h4 className="font-semibold">Stripe Connect · US sandbox</h4>
      {notice && <p role="status">{notice}</p>}
      <p>
        This firm receives client payments directly in USD. SerawitLaw bills the software subscription
        separately.
      </p>
      <dl className="grid grid-cols-2 gap-2">
        <dt>Online payments</dt>
        <dd>{ready ? 'Enabled' : 'Disabled'}</dd>
        <dt>Card payments</dt>
        <dd>{account?.card_status || 'Unverified'}</dd>
        <dt>Payouts</dt>
        <dd>{account?.payout_status || 'Unverified'}</dd>
        {account?.requirements_status && (
          <>
            <dt>Requirements</dt>
            <dd>{account.requirements_status.replace(/_/g, ' ')}</dd>
          </>
        )}
      </dl>
      {account?.verified_at && <p>Last checked {new Date(account.verified_at).toLocaleString()}</p>}
      {checklist && !disconnected && <StripeRequirements checklist={checklist} />}
      {pending && enrolled && !open && !checklist && (
        <p>Choose <strong>Check status</strong> to refresh your firm’s card, payout and verification status.</p>
      )}
      {pending && enrolled && (!checklist || checklist.due > 0) && (
        <p>Enter a fresh payment code and choose <strong>Continue on Stripe</strong> to finish in this tab.</p>
      )}
      {pending && checklist?.due === 0 && checklist.reviewing > 0 && (
        <p>Wait for Stripe to finish its review, then check status again.</p>
      )}
      {setup.checks && (!setup.available || !setup.webhookReady) && (
        <div className="space-y-2 rounded-lg bg-muted p-3" role="status">
          <h5 className="font-medium">Platform setup needed</h5>
          <p>Ask the platform administrator to check these billing service settings.</p>
          <ul className="list-disc space-y-1 pl-5">
            {!setup.checks.publishableKey && <li>TEST publishable key</li>}
            {!setup.checks.serverKey && <li>TEST server key for Connect</li>}
            {setup.localCli && !setup.webhookReady && <li>Start the Stripe CLI listener with the matching TEST keys</li>}
            {!setup.localCli && !setup.checks.origin && <li>Public HTTPS webhook address</li>}
            {!setup.localCli && !setup.checks.signingSecret && <li>Signing secret for the connected-account webhook</li>}
          </ul>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void reload()}>
            Check setup again
          </Button>
        </div>
      )}
      {!setup.checks && !setup.available && (
        <p role="status">
          Ask the platform administrator to configure the Stripe Connect sandbox keys on the billing service.
        </p>
      )}
      {!setup.checks && !setup.webhookReady && (
        <p>Online payments require a connected-account webhook and its signing secret.</p>
      )}
      {disconnected && <p>Account closed. Contact platform support.</p>}
      {setup.available && enrolled && !disconnected && (!open || pending) && (
        <form onSubmit={start} className="flex flex-wrap gap-2">
          <Input
            className="max-w-xs"
            name="code"
            pattern="[0-9]{6}"
            inputMode="numeric"
            required
            autoComplete="one-time-code"
            placeholder="Fresh payment authenticator code"
            aria-label="Stripe Connect payment code"
          />
          {pending && <Button disabled={busy} type="submit" value="hosted">Continue on Stripe</Button>}
          {!open && (
            <Button disabled={busy} type="submit" variant={pending ? 'outline' : 'default'}>
              {active ? 'Manage Stripe account' : account ? 'Resume onboarding' : 'Set up Stripe Connect'}
            </Button>
          )}
          {account && !open && (
            <Button type="button" variant="outline" disabled={busy} onClick={() => void refresh()}>
              {busy ? 'Please wait…' : 'Check status'}
            </Button>
          )}
        </form>
      )}
      {error && <p role="alert" className="break-words rounded-lg bg-destructive/10 p-3 text-destructive">{error}</p>}
      <div ref={host} />
      {open && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void refresh()}>
          Close and check status
        </Button>
      )}
    </div>
  );
}
