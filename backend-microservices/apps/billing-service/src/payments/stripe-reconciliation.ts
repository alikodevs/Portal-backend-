import { Mode, StripeStore } from './stripe-store';
import { hasCredits } from '../invoices/hosted-invoices';

export async function reconcile(store: StripeStore, tenant: string, env: Mode) {
  const { stripe, config } = await store.client(tenant, env);
  const discrepancies: string[] = [];
  // Inspect local obligations of any age, never unrelated merchant transactions.
  const rows = await store.run(
    tenant,
    async (db) =>
      (
        await db.query(
          `SELECT *,created_at < now()-interval '24 hours' AS overdue FROM stripe_attempts
     WHERE config_id=$1 AND tenant_id=$2
       AND (status IN ('OPEN','SETTLED') OR hosted_state='REVIEW') ORDER BY created_at`,
          [config.id, tenant],
        )
      ).rows,
  );
  for (const row of rows) {
    try {
      if (row.hosted_state === 'REVIEW') {
        discrepancies.push(row.hosted_invoice_id || row.id);
      } else if (row.hosted_invoice_id) {
        const invoice = await stripe.invoices.retrieve(row.hosted_invoice_id);
        if (
          hasCredits(invoice) ||
          invoice.metadata?.operationId !== row.id ||
          invoice.currency !== row.currency ||
          invoice.total !== Number(row.amount_minor) ||
          (row.hosted_state === 'DRAFT' ? invoice.status !== 'draft' : invoice.status !== 'open') ||
          (invoice.due_date && invoice.due_date < Date.now() / 1000)
        )
          discrepancies.push(row.hosted_invoice_id);
      } else if (row.session_id) {
        const session = await stripe.checkout.sessions.retrieve(row.session_id);
        if (
          session.payment_status === 'paid' ||
          session.status === 'expired' ||
          session.metadata?.attemptId !== row.id ||
          session.amount_total !== Number(row.amount_minor) ||
          session.currency !== row.currency ||
          row.overdue
        )
          discrepancies.push(row.session_id);
      } else if (row.intent_id) {
        const intent = await stripe.paymentIntents.retrieve(row.intent_id);
        if (
          intent.status === 'succeeded' ||
          intent.status === 'canceled' ||
          intent.metadata?.attemptId !== row.id ||
          intent.amount !== Number(row.amount_minor) ||
          intent.currency !== row.currency ||
          row.overdue
        )
          discrepancies.push(row.intent_id);
      } else if (row.overdue) discrepancies.push(row.id);
    } catch {
      discrepancies.push(row.id);
    }
  }
  await store.run(tenant, (db) =>
    db.query('INSERT INTO reconciliation_runs(tenant_id,config_id,discrepancies) VALUES($1,$2,$3)', [
      tenant,
      config.id,
      JSON.stringify(discrepancies),
    ]),
  );
  return { discrepancies };
}
