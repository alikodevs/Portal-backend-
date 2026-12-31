import { useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authService } from '../api/authService';
import { useAuthStore } from '../model/authStore';

export function StaffVerification() {
  const { user, verifyStaff, signOut } = useAuthStore();
  const [setupKey, setSetupKey] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const needsSetup = !user?.mfa_enrolled;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (needsSetup && !setupKey) {
        const result = await authService.enrollStaff();
        if (!result.key) throw new Error('Could not start authenticator setup.');
        setSetupKey(result.key);
      } else {
        await verifyStaff(code);
      }
    } catch (err) {
      setCode('');
      setError(err instanceof Error ? err.message : 'Verification failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/40 p-5">
      <div className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-7 shadow-sm">
        <ShieldCheck className="size-9 text-primary" aria-hidden />
        <h1 className="text-2xl font-semibold">Verify your staff account</h1>
        {!user?.mfa_challenge ? (
          <p>Sign in again to start verification for this session.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {needsSetup && (
              <p className="text-sm">Add a new account in your authenticator app. Choose manual entry and a time-based code. Keep the setup key private.</p>
            )}
            {setupKey && (
              <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
                <p>Setup key for {user.email}</p>
                <code className="block select-all break-all font-bold">{setupKey}</code>
              </div>
            )}
            {(!needsSetup || setupKey) && (
              <label className="block space-y-2 text-sm font-medium">
                <span>Six-digit code from your authenticator</span>
                <Input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required
                  className="text-center text-lg tracking-[0.35em]" />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button className="w-full" disabled={busy}>
              {busy ? 'Please wait…' : needsSetup && !setupKey ? 'Set up authenticator' : 'Verify and continue'}
            </Button>
          </form>
        )}
        <Button className="w-full" variant="outline" disabled={busy} onClick={() => void signOut()}>
          {user?.mfa_challenge ? 'Sign out' : 'Return to staff sign-in'}
        </Button>
      </div>
    </main>
  );
}
