type Balance = { currency: string | null; remaining_cents?: number };

export function balanceByCurrency(invoices: Balance[]) {
  const totals = new Map<string, number | undefined>();
  for (const invoice of invoices) {
    const currency = invoice.currency?.toUpperCase() || '';
    const cents = invoice.remaining_cents;
    const total = totals.has(currency) ? totals.get(currency) : 0;
    totals.set(
      currency,
      total === undefined || cents === undefined || !Number.isSafeInteger(cents) || cents < 0
        ? undefined
        : total + cents,
    );
  }
  return totals;
}

export function money(cents: number | undefined, currency: string | null) {
  if (!currency || !/^[a-z]{3}$/i.test(currency) || cents === undefined || !Number.isSafeInteger(cents))
    return 'Balance unavailable';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(
    cents / 100,
  );
}
