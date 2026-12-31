import type Stripe from 'stripe';

type Requirements = NonNullable<Stripe.V2.Core.Account['requirements']>;
type Entry = Requirements['entries'][number];

// Send only fixed categories. Stripe references may contain person IDs and inquiry tokens.
function category(entry: Entry) {
  const name = entry.description.toLowerCase();
  if (/bank|external_account|payout/.test(name)) return 'bank';
  if (/email|phone/.test(name)) return 'contact';
  if (/address|postal_code/.test(name)) return 'address';
  if (/tos_acceptance|terms_of_service|attestation/.test(name)) return 'terms';
  if (/document|verification|identity|ssn|id_number/.test(name)) return 'identity';
  if (entry.reference?.type === 'person' || /person|representative|owner/.test(name)) return 'people';
  if (/company|business|merchant|mcc|website|tax_id/.test(name)) return 'business';
  return 'other';
}

export function summarizeRequirements(requirements: Requirements | null | undefined) {
  if (!requirements?.entries) return null;
  const categories: Partial<Record<ReturnType<typeof category>, number>> = {};
  const summary = { due: 0, overdue: 0, reviewing: 0, later: 0, categories };
  for (const item of requirements.entries) {
    if (item.awaiting_action_from === 'stripe') {
      summary.reviewing++;
    } else if (item.minimum_deadline.status === 'eventually_due') {
      summary.later++;
    } else {
      summary.due++;
      if (item.minimum_deadline.status === 'past_due') summary.overdue++;
      const key = category(item);
      categories[key] = (categories[key] ?? 0) + 1;
    }
  }
  return summary;
}
