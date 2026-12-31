const labels = {
  contact: 'Email and phone',
  address: 'Addresses',
  people: 'Owners and representatives',
  identity: 'Identity and documents',
  business: 'Business details',
  bank: 'Bank and payout details',
  terms: 'Agreements',
  other: 'Other Stripe requirements',
};

export type Checklist = {
  due: number;
  overdue: number;
  reviewing: number;
  later: number;
  categories: Partial<Record<keyof typeof labels, number>>;
};

export function StripeRequirements({ checklist }: { checklist: Checklist }) {
  const { due, overdue, reviewing, later, categories } = checklist;
  return (
    <section className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <h5 className="font-semibold">Stripe verification</h5>
      {due > 0 ? (
        <>
          <p>{due} {due === 1 ? 'item needs' : 'items need'} your attention{overdue > 0 && ` · ${overdue} past due`}</p>
          <dl className="divide-y">
            {(Object.keys(labels) as (keyof typeof labels)[]).map(key =>
              categories[key] ? (
                <div className="flex justify-between gap-2 py-1" key={key}>
                  <dt>{labels[key]}</dt>
                  <dd className="font-medium tabular-nums">{categories[key]}</dd>
                </div>
              ) : null,
            )}
          </dl>
          <p>Open Stripe to see the exact fields and provide your information securely.</p>
        </>
      ) : (
        <p>Stripe currently lists no items for you to complete.</p>
      )}
      {reviewing > 0 && <p>Under review by Stripe · {reviewing}</p>}
      {later > 0 && <p>Due later · {later}</p>}
    </section>
  );
}
