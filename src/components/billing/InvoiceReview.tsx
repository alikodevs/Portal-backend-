import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { billingService } from '@/services/billingService';

type Props = { role?: string; invoiceId: string; stripeId: string };

export function InvoiceReview({ role, invoiceId, stripeId }: Props) {
  const cache = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const admin = role === 'FIRM_ADMIN' || role === 'SUPER_ADMIN';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin || busy) return;
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code') || '');
    form.reset();
    setBusy(true);
    setError('');
    try {
      const { state } = await billingService.resolveInvoiceReview(invoiceId, code);
      toast({
        title: 'Invoice review closed',
        description:
          state === 'PAID'
            ? 'The invoice remains paid. No payments were changed.'
            : 'The client can open the original Stripe invoice again.',
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not verify the invoice. Please try again.');
    } finally {
      await Promise.all(
        ['invoices', 'client-invoices', 'firm-stripe'].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
      <p>
        <strong>Under review</strong> · Stripe invoice <code className="break-all">{stripeId}</code>. Portal
        payments and reminders are paused.
      </p>
      {admin ? (
        <form className="space-y-2" onSubmit={submit}>
          <p>
            Only release this hold if the credit was voided while the invoice was open in Stripe TEST. We’ll
            check the ledger first. An unpaid invoice will reopen for payment. A paid invoice will stay paid.
          </p>
          <label className="block space-y-1">
            <span>Fresh payment authenticator code</span>
            <Input
              name="code"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              disabled={busy}
            />
          </label>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? 'Checking Stripe…' : 'Check and release'}
          </Button>
        </form>
      ) : (
        <p>Ask a firm administrator to check this invoice in Stripe.</p>
      )}
    </section>
  );
}
