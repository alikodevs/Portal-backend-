import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import api, { ApiError } from '@/shared/api';

type Props = { staffEmail?: string | null; onVerified: () => Promise<void> };

export function PaymentAuthenticator({ staffEmail, onVerified }: Props) {
  const [setupKey, setSetupKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [hasOuterSpaces, setHasOuterSpaces] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const verifying = Boolean(setupKey);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const input = form.elements.namedItem(verifying ? 'code' : 'password');
    if (!(input instanceof HTMLInputElement)) return;
    const value = verifying ? input.value.replace(/\s/g, '') : input.value;
    if (verifying ? !/^\d{6}$/.test(value) : !value) {
      setError(verifying
        ? 'Enter the six-digit code from your payment authenticator.'
        : 'Enter your staff sign-in password to continue.');
      input.focus();
      return;
    }
    setBusy(true);
    setError('');
    setVisible(false);
    setHasOuterSpaces(false);
    form.reset();
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    try {
      const options = { signal: controller.signal, skipAuthRefresh: true };
      if (verifying) {
        const result = await api.post<{ enrolled: boolean }>(
          '/payments/stripe/confirm-enrollment', { code: value }, options,
        );
        if (!result?.enrolled) throw new Error('Could not confirm enrollment. Refresh and check your status.');
        await onVerified();
      } else {
        const result = await api.post<{ uri: string }>('/payments/stripe/enroll', { password: value }, options);
        const secret = result?.uri?.startsWith('otpauth://totp/') && new URL(result.uri).searchParams.get('secret');
        if (!secret) throw new Error('No setup key was returned. Try again.');
        setSetupKey(secret);
      }
    } catch (err) {
      if (controller.signal.aborted) {
        setError('The request timed out. Refresh to check your enrollment status.');
      } else if (err instanceof ApiError && err.status === 401) {
        setError('Your session expired. Sign in to your firm again.');
      } else if (!verifying && err instanceof ApiError && err.status === 409) {
        setError(err.message);
        await onVerified();
      } else if (err instanceof TypeError) {
        setError('Unable to reach the payment service. Check your connection and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to set up payment verification. Try again.');
      }
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} aria-busy={busy} className="space-y-3 rounded-xl border p-4">
      {verifying ? (
        <>
          <h4 className="font-semibold">Step 2 of 2 · Verify your payment code</h4>
          <p>Add a separate time-based entry called Firm Payments in your authenticator app. Enter this setup key manually and keep it private.</p>
          <code className="block select-all break-all rounded bg-muted p-3" aria-label="Authenticator setup key">{setupKey}</code>
          <label className="block space-y-1">
            <span>Six-digit payment code</span>
            <Input autoFocus name="code" required autoComplete="one-time-code" inputMode="numeric" disabled={busy} />
          </label>
        </>
      ) : (
        <>
          <h4 className="font-semibold">Step 1 of 2 · Confirm your staff password</h4>
          {staffEmail && (
            <label className="block space-y-1">
              <span>Signed in as</span>
              <Input readOnly name="username" autoComplete="username" value={staffEmail} />
            </label>
          )}
          <p>Enter your firm sign-in password. You’ll enter a six-digit payment code in step 2.</p>
          <div className="flex gap-2">
            <Input type={visible ? 'text' : 'password'} name="password" required autoComplete="current-password"
              aria-label="Staff sign-in password" placeholder="Confirm your password" disabled={busy}
              onChange={event => {
                const value = event.currentTarget.value;
                setHasOuterSpaces(value !== value.trim());
                setError('');
              }} />
            <Button type="button" variant="outline" disabled={busy} aria-pressed={visible}
              aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
              {visible ? 'Hide' : 'Show'}
            </Button>
          </div>
          {hasOuterSpaces && <p role="status">The password starts or ends with whitespace. Check for extra spaces before submitting.</p>}
        </>
      )}
      {error && <p role="alert" className="rounded bg-destructive/10 p-3 text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}>
        {busy ? (verifying ? 'Verifying code…' : 'Creating setup key…') :
          (verifying ? 'Verify payment authenticator' : 'Set up authenticator')}
      </Button>
    </form>
  );
}
