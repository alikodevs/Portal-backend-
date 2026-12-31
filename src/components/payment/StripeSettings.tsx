import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api from '@/shared/api';
import { PaymentAuthenticator } from './PaymentAuthenticator';
import { FirmConnect, type ConnectedAccount, type ConnectSetup } from './FirmConnect';

type Account = ConnectedAccount & {
  mode: string;
  connection_type: 'KEY' | 'CONNECT';
  account_id: string;
  masked_key: string;
  url?: string;
};
type Settings = {
  enrolled: boolean;
  mode: string;
  webhookReady: boolean;
  testOnly?: boolean;
  connect?: ConnectSetup;
  data: Account[];
};
type Entry = {
  id: string;
  received_at?: string;
  event_type?: string;
  object_id?: string | null;
  status?: string;
  last_error?: string;
  checked_at?: string;
  discrepancies?: string[];
};
const base = '/payments/stripe/';

export function StripeSettings({ scope, staffEmail }: { scope: string; staffEmail?: string | null }) {
  const cache = useQueryClient();
  const key = ['firm-stripe', scope];
  const [mode, setMode] = useState('TEST');
  const [view, setView] = useState('events');
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showKeys, setShowKeys] = useState(false);
  const settings = useQuery({
    queryKey: [...key, 'settings'],
    queryFn: () => api.get<Settings>(base + 'settings'),
    retry: false,
  });
  const account = settings.data?.data?.find((item) => item.mode === mode);
  const embedded = account?.connection_type === 'CONNECT';
  const offerConnect = mode === 'TEST' && !!settings.data?.connect && (!account || embedded);
  const history = useQuery({
    queryKey: [...key, mode, view, offset],
    queryFn: () => api.get<{ data: Entry[] }>(base + view, { mode, offset }),
    enabled: !!settings.data?.enrolled && !!account,
    refetchInterval: (query) =>
      view === 'events' &&
      query.state.data?.data.some((item) =>
        ['RECEIVED', 'PROCESSING', 'RETRY_PENDING'].includes(item.status || ''),
      )
        ? 10000
        : false,
  });

  async function reload() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: key }),
      cache.invalidateQueries({ queryKey: ['payments', 'stripe', 'config'] }),
    ]);
  }

  async function submit(action: string, form: HTMLFormElement) {
    if (action === 'disconnect' && !window.confirm('Disconnect this firm’s ' + mode + ' account?')) return;
    const values = new FormData(form);
    setBusy(true);
    setMessage('');
    form.reset();
    try {
      await api.post(
        base + action,
        ['connect', 'rotate'].includes(action)
          ? { mode, ...Object.fromEntries(values) }
          : { mode, code: values.get('code') },
      );
      setMessage('Request completed.');
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to complete request');
    } finally {
      setBusy(false);
    }
  }

  if (settings.error)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p role="alert">Could not load Stripe settings. {settings.error.message}</p>
        <Button variant="outline" disabled={settings.isFetching} onClick={() => void settings.refetch()}>
          Try again
        </Button>
      </div>
    );
  if (!settings.data) return <p>Loading payment settings…</p>;
  return (
    <section className="space-y-4 text-sm">
      <h3 className="font-semibold">Stripe payments</h3>
      <p>Checkout environment · {settings.data.mode}</p>
      {settings.data.webhookReady === false && (!offerConnect || showKeys) && (
        <p className="rounded-lg border bg-muted p-3">
          To connect a Stripe account, the server needs a public HTTPS webhook address. Ask your administrator
          to configure <code>STRIPE_WEBHOOK_ORIGIN</code> on the billing service.
        </p>
      )}
      <label>
        Account configuration
        <select
          className="ml-3 rounded border bg-background p-2"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setShowKeys(false);
            setOffset(0);
            setMessage('');
          }}
        >
          <option>TEST</option>
          {!settings.data.testOnly && <option>LIVE</option>}
        </select>
      </label>
      <p>
        {account
          ? account.account_id + ' · ' + account.status + (embedded ? '' : ' · ••••' + account.masked_key)
          : 'No account connected'}
      </p>
      {account?.url && (
        <Input readOnly aria-label="Webhook URL" onFocus={(e) => e.target.select()} value={account.url} />
      )}
      {message && <p role="status">{message}</p>}
      {settings.data.enrolled ? (
        <p role="status">Payment authenticator verified.</p>
      ) : (
        <PaymentAuthenticator key={scope} staffEmail={staffEmail} onVerified={reload} />
      )}
      {mode === 'TEST' && settings.data.connect && (!account || embedded) && (
        <FirmConnect
          key={scope}
          setup={settings.data.connect}
          account={account}
          enrolled={settings.data.enrolled}
          reload={reload}
        />
      )}
      {offerConnect && !account && settings.data.enrolled && (
        <Button type="button" variant="ghost" aria-expanded={showKeys} onClick={() => setShowKeys(!showKeys)}>
          {showKeys ? 'Hide restricted key setup' : 'Use an existing restricted key instead'}
        </Button>
      )}
      {settings.data.enrolled && (account || !offerConnect || showKeys) && (
        <form
          key={mode}
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
            if (action) void submit(action, e.currentTarget);
          }}
        >
          {settings.data.enrolled && !account && settings.data.connect && mode === 'TEST' && (
            <h4 className="font-semibold">Alternative setup with an existing restricted key</h4>
          )}
          {(settings.data.webhookReady !== false || account) && (
            <Input
              name="code"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6}"
              placeholder="Fresh six-digit authenticator code"
            />
          )}
          {settings.data.enrolled && !embedded && settings.data.webhookReady !== false && (
            <>
              <Input
                name="key"
                type="password"
                autoComplete="off"
                placeholder="Restricted key for connection or rotation"
              />
              <Input name="publishableKey" autoComplete="off" placeholder="Publishable key (optional)" />
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {embedded ? (
              <Button disabled={busy || account.status !== 'ACTIVE'} value="reconciliation">
                Reconcile
              </Button>
            ) : (
              <Button
                disabled={busy || settings.data.webhookReady === false}
                value={account?.url ? 'rotate' : 'connect'}
              >
                {account?.url ? 'Rotate credentials' : 'Connect account'}
              </Button>
            )}
            {account?.url &&
              ['test', 'reconciliation', 'disconnect'].map((op) => (
                <Button key={op} disabled={busy} variant="outline" value={op}>
                  {op === 'reconciliation' ? 'Reconcile' : op === 'test' ? 'Test connection' : 'Disconnect'}
                </Button>
              ))}
          </div>
          {account && (
            <>
              <div className="flex flex-wrap gap-2">
                {['events', 'reconciliation'].map((name) => (
                  <Button
                    key={name}
                    type="button"
                    variant={view === name ? 'secondary' : 'ghost'}
                    onClick={() => {
                      setOffset(0);
                      setView(name);
                    }}
                  >
                    {name === 'events' ? 'Webhook events' : 'Reconciliation history'}
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  disabled={history.isFetching}
                  onClick={() => void history.refetch()}
                >
                  Refresh history
                </Button>
              </div>
              {history.isLoading && <p role="status">Loading payment history…</p>}
              {history.error && <p role="alert">{history.error.message}</p>}
              {history.data?.data.length === 0 && <p>No records found.</p>}
              {history.data?.data.map((item) => (
                <div className="border-t py-2" key={item.id}>
                  {new Date(item.received_at || item.checked_at || '').toLocaleString()} ·{' '}
                  {item.event_type || 'Reconciliation'} ·{' '}
                  {item.status || (item.discrepancies?.length || 0) + ' discrepancies'} {item.last_error}
                  {item.object_id && (
                    <p className="mt-1 break-all text-xs">
                      {item.event_type === 'invoice.payment_failed'
                        ? 'Payment attempt failed. Check the current balance for invoice '
                        : 'Check the linked invoice in Stripe for credit note '}
                      <code>{item.object_id}</code>
                    </p>
                  )}
                  {!!item.discrepancies?.length && (
                    <details className="mt-2">
                      <summary className="cursor-pointer">Payment references to review</summary>
                      <ul className="mt-1 space-y-1 break-all font-mono text-xs">
                        {item.discrepancies.map((id) => (
                          <li key={id}>{id}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {item.status === 'DEAD_LETTER' && (
                    <Button disabled={busy} value={'events/' + item.id + '/replay'}>
                      Replay
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" variant="ghost" disabled={!offset} onClick={() => setOffset(offset - 25)}>
                Previous
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={history.data?.data.length !== 25}
                onClick={() => setOffset(offset + 25)}
              >
                Next
              </Button>
            </>
          )}
        </form>
      )}
    </section>
  );
}
