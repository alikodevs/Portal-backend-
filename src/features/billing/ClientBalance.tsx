import type { Invoice } from '@/services/billingService';
import { balanceByCurrency, money } from './balance';

export function ClientBalance({ invoices }: { invoices?: Invoice[] }) {
  if (!invoices) return <>Balance unavailable</>;
  const due = invoices.filter(invoice => invoice.status === 'DUE' || invoice.status === 'OVERDUE');
  const collectible = due.filter(invoice => invoice.hosted_state !== 'REVIEW');
  const reviews = invoices.filter(invoice => invoice.hosted_state === 'REVIEW').length;
  const totals = balanceByCurrency(collectible);

  return (
    <>
      {!due.length && money(0, 'USD')}
      {Array.from(totals, ([currency, cents]) => (
        <span key={currency} className="block break-words">{money(cents, currency)}</span>
      ))}
      {reviews > 0 && (
        <span className="block text-sm font-medium">
          {reviews} {reviews === 1 ? 'invoice' : 'invoices'} under review
        </span>
      )}
    </>
  );
}
