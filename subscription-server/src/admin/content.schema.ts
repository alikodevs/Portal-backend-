import { z } from 'zod';

const str = (max = 400) => z.string().trim().max(max);
const req = (max = 400) => z.string().trim().min(1, 'Required').max(max);
const list = (max = 30, item = req(300)) => z.array(item).max(max);
const qa = z.tuple([req(200), req(1200)]);
const hero = z.object({ title: req(160), lede: req(400) });

export const ICONS = [
  'plane',
  'heart-pulse',
  'users',
  'gavel',
  'briefcase',
  'home',
  'scroll-text',
  'id-card',
  'scale',
  'landmark',
  'baby',
  'building-2',
  'shield',
  'key-round',
  'history',
  'lock',
  'download',
  'user-x',
  'shield-check',
  'message-circle',
  'database',
  'credit-card',
  'file-text',
  'calendar-check',
] as const;

export const practiceSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,40}$/, 'Use lowercase letters, numbers and dashes.'),
  name: req(60),
  icon: z.enum(ICONS),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #F36302.'),
  enabled: z.boolean(),
  stages: list(10, req(40)).min(2, 'Add at least two stages.'),
  cases: list(12, req(80)),
  intake: list(12, req(120)),
  docs: list(12, req(120)),
});

export const CONTENT_SCHEMAS = {
  site: z.object({
    name: req(60),
    city: req(80),
    domain: req(120),
    contactEmail: z.string().trim().email().or(z.literal('')),
    footerBlurb: req(200),
    announcement: z.object({
      enabled: z.boolean(),
      text: str(160),
      link: str(200).refine(
        (v) => !v || /^(https?:\/\/|\/(?!\/)|#)/.test(v),
        'Use a website URL or a local path.',
      ),
    }),
    founding: z.object({ enabled: z.boolean(), line: req(200) }),
  }),
  home: z.object({
    heroTitle: req(120),
    heroLede: req(400),
    firmTitle: req(80),
    firmItems: list(6, req(90)),
    clientTitle: req(80),
    clientItems: list(6, req(90)),
    pricingTitle: req(120),
    pricingLede: req(240),
    closingTitle: req(140),
  }),
  pages: z.object({
    product: hero,
    practices: hero,
    clientPortal: hero,
    pricing: hero,
    security: hero,
    about: hero,
    aboutValues: z.array(z.object({ title: req(80), text: req(300) })).max(6),
    aboutStory: req(600),
  }),
  practiceAreas: z
    .array(practiceSchema)
    .min(1)
    .max(16)
    .refine((a) => new Set(a.map((p) => p.slug)).size === a.length, 'Each practice needs its own slug.'),
  flow: z
    .array(z.object({ title: req(60), text: req(220) }))
    .min(3)
    .max(6),
  setup: z
    .array(z.object({ when: req(30), title: req(60), text: req(200) }))
    .min(2)
    .max(6),
  compare: z
    .array(z.object({ group: req(60), rows: z.array(z.tuple([req(80), str(40), str(40), str(40)])).max(12) }))
    .max(8),
  addons: z.array(z.object({ icon: z.enum(ICONS), title: req(60), text: req(200) })).max(8),
  security: z.array(z.object({ icon: z.enum(ICONS), title: req(60), text: req(200) })).max(9),
  faqs: z.object({
    pricing: z.array(qa).max(16),
    client: z.array(qa).max(16),
    security: z.array(qa).max(16),
  }),
  legal: z.object({
    terms: z.object({ updated: req(40), sections: z.array(z.object({ h: req(100), p: req(2000) })).max(30) }),
    privacy: z.object({
      updated: req(40),
      sections: z.array(z.object({ h: req(100), p: req(2000) })).max(30),
    }),
  }),
};

export const CONTENT_KEYS = Object.keys(CONTENT_SCHEMAS) as (keyof typeof CONTENT_SCHEMAS)[];

export const CONTENT_LABELS = {
  site: 'Site settings',
  home: 'Homepage',
  pages: 'Page headings',
  practiceAreas: 'Practice areas',
  flow: 'Matter flow',
  setup: 'Setup timeline',
  compare: 'Plan comparison',
  addons: 'Add-ons',
  security: 'Security points',
  faqs: 'FAQs',
  legal: 'Terms and privacy',
};

const P = (
  slug: string,
  name: string,
  icon: string,
  color: string,
  stages: string[],
  cases: string[],
  intake: string[],
  docs: string[],
) => ({
  slug,
  name,
  icon,
  color,
  enabled: true,
  stages,
  cases,
  intake,
  docs,
});

export const CONTENT_DEFAULTS = {
  site: {
    name: 'Practice Portal',
    city: 'Seattle, Washington',
    domain: 'practiceportal.alikohub.com',
    contactEmail: '',
    footerBlurb: 'Practice management and a client portal for law firms, built for eight practice areas.',
    announcement: { enabled: false, text: '', link: '' },
    founding: {
      enabled: true,
      line: '20% off for 12 months, price locked for 24, free setup and data import.',
    },
  },
  home: {
    heroTitle: 'One case. Two sides. No chasing.',
    heroLede:
      'Your firm and your clients work from the same case, in real time. Booking, intake, documents, messages and billing, for all eight practice areas.',
    firmTitle: 'Less admin, more billable work.',
    firmItems: [
      'See every matter by practice and stage',
      'Get paid for consults before they happen',
      'Stop retyping intake into your system',
      'Know who changed what, and when',
    ],
    clientTitle: 'Clear answers, without calling.',
    clientItems: [
      'Book a time that works, from their phone',
      'Always know the next step in their case',
      'Send documents without email attachments',
      'Message their attorney with a record',
    ],
    pricingTitle: 'Pay per firm user. Clients are always free.',
    pricingLede: 'Every plan includes all eight practice areas and unlimited client logins.',
    closingTitle: 'Give your clients the experience your work deserves.',
  },
  pages: {
    product: {
      title: 'Everything your firm runs on, connected.',
      lede: "From the first booking to the final invoice, one record follows each matter. Here is what's inside.",
    },
    practices: {
      title: 'Eight practice areas, ready on day one.',
      lede: 'Each comes with its own stages, intake questions and document checklist. Change any of it in Settings.',
    },
    clientPortal: {
      title: 'Fewer "any update?" calls. Happier clients.',
      lede: 'Clients book, answer intake, upload documents, pay and message you in one place. Client logins are always free.',
    },
    pricing: {
      title: 'Simple pricing. Every practice area included.',
      lede: 'Pay per firm user. Client logins are always free.',
    },
    security: {
      title: 'Built for confidential work.',
      lede: "Your clients trust you with their most private matters. Here's how the portal protects that trust.",
    },
    about: {
      title: 'Law firm software that knows immigration from injury.',
      lede: 'We build Practice Portal in Seattle, alongside a law firm that runs its practice on it every day.',
    },
    aboutValues: [
      {
        title: 'Built with a working firm',
        text: 'Every screen was shaped by attorneys and staff using it on real matters, from first consult to closed file.',
      },
      {
        title: 'Every practice is different',
        text: "Immigration doesn't move like injury, so each practice gets its own stages, intake and checklist.",
      },
      {
        title: 'Clients deserve clarity',
        text: 'A client who can see their next step calls less and refers more.',
      },
    ],
    aboutStory:
      "We're onboarding 25 founding firms in Washington first, with setup and training in person or online, then opening to more states.",
  },
  practiceAreas: [
    P(
      'immigration',
      'Immigration Law',
      'plane',
      '#F59E0B',
      ['Intake', 'Forms', 'Filed', 'Biometrics', 'Interview', 'Decision'],
      [
        'Family petitions (I-130)',
        'Adjustment of status (I-485)',
        'Naturalization (N-400)',
        'Work permits (I-765)',
        'Asylum',
        'TPS and renewals',
      ],
      [
        'Country of citizenship',
        'Date and place of last US entry',
        'Current immigration status',
        'Who is filing, and their relationship to you',
        'Any past visa denials or removals',
      ],
      [
        'Passport photo page',
        'Birth certificate with translation',
        'Marriage certificate, if filing as a spouse',
        'Proof of status (I-94, visas)',
        'Two passport-style photos',
      ],
    ),
    P(
      'personal-injury',
      'Personal Injury',
      'heart-pulse',
      '#F43F5E',
      ['Intake', 'Treatment', 'Demand', 'Negotiation', 'Settlement'],
      [
        'Auto collisions',
        'Slip and fall',
        'Medical negligence',
        'Dog bites',
        'Wrongful death',
        'Workplace injury',
      ],
      [
        'Date and place of the incident',
        'Type of incident',
        'Injuries and treatment so far',
        'Insurance details for both sides',
        'Police report number',
      ],
      [
        'Police or incident report',
        'Medical records and bills',
        'Photos of the scene and injuries',
        'Insurance correspondence',
        'Proof of lost wages',
      ],
    ),
    P(
      'family-law',
      'Family Law',
      'users',
      '#A78BFA',
      ['Intake', 'Petition', 'Disclosures', 'Mediation', 'Final Orders'],
      [
        'Divorce and separation',
        'Custody and parenting plans',
        'Child and spousal support',
        'Adoption',
        'Guardianship',
        'Protection orders',
      ],
      [
        'County where you live',
        'Date of marriage or separation',
        'Children and their ages',
        'Is there an existing order?',
        'Safety concerns',
      ],
      [
        'Marriage certificate',
        'Existing court orders',
        'Financial disclosure forms',
        'Pay stubs and tax returns',
        'Parenting plan draft',
      ],
    ),
    P(
      'criminal-defense',
      'Criminal Defense',
      'gavel',
      '#0EA5E9',
      ['Arraignment', 'Discovery', 'Pretrial', 'Plea', 'Trial', 'Sentencing'],
      [
        'DUI',
        'Misdemeanors',
        'Felonies',
        'Domestic violence charges',
        'Expungement and vacation',
        'Juvenile matters',
      ],
      [
        'Charges and case number',
        'Court and next court date',
        'Arrest date and agency',
        'Are you in custody?',
        'Prior record',
      ],
      [
        'Charging documents',
        'Police report',
        'Bail or release conditions',
        'Witness contacts',
        'Court notices',
      ],
    ),
    P(
      'business',
      'Business & Corporate',
      'briefcase',
      '#10B981',
      ['Intake', 'Drafting', 'Review', 'Negotiation', 'Execution', 'Closing'],
      [
        'Formation',
        'Contracts',
        'Partnership agreements',
        'Buying or selling a business',
        'Compliance',
        'Disputes',
      ],
      [
        'Business name and entity type',
        'State of formation',
        'What you need help with',
        'Other parties involved',
        'Deadline or signing date',
      ],
      [
        'Formation documents',
        'Operating agreement or bylaws',
        'Draft contracts',
        'Prior correspondence',
        'Financial statements',
      ],
    ),
    P(
      'real-estate',
      'Real Estate',
      'home',
      '#CA8A04',
      ['Contract', 'Diligence', 'Financing', 'Closing', 'Recording'],
      [
        'Residential purchase',
        'Commercial purchase',
        'Leases',
        'Title issues',
        'Landlord–tenant',
        'Closings',
      ],
      [
        'Property address',
        'Buying, selling or leasing?',
        'Purchase price and closing date',
        'Other parties and agents',
        'Financing type',
      ],
      ['Purchase agreement', 'Title report', 'Inspection reports', 'Loan documents', 'HOA documents'],
    ),
    P(
      'estate-planning',
      'Estate Planning & Probate',
      'scroll-text',
      '#6366F1',
      ['Design', 'Drafting', 'Review', 'Signing', 'Funding'],
      [
        'Wills',
        'Revocable trusts',
        'Powers of attorney',
        'Health care directives',
        'Probate',
        'Trust administration',
      ],
      [
        'Marital status and children',
        'Main assets',
        'Who you want to name as executor',
        'Existing will or trust',
        'Health care wishes',
      ],
      [
        'Existing wills or trusts',
        'Deeds',
        'Account statements',
        'Beneficiary forms',
        'IDs for named people',
      ],
    ),
    P(
      'employment',
      'Employment Law',
      'id-card',
      '#14B8A6',
      ['Intake', 'Agency Charge', 'Right-to-Sue', 'Litigation', 'Settlement'],
      [
        'Wrongful termination',
        'Discrimination',
        'Harassment',
        'Unpaid wages',
        'Retaliation',
        'Severance review',
      ],
      [
        'Employer name and your role',
        'What happened, and when',
        'Are you still employed?',
        'Any complaints filed',
        'Witnesses',
      ],
      [
        'Offer letter or contract',
        'Pay records',
        'Performance reviews',
        'Emails or messages',
        'Termination letter',
      ],
    ),
  ],
  flow: [
    {
      title: 'Booked online',
      text: 'Clients pick a practice area and a time, and pay the consult fee before they arrive.',
    },
    {
      title: 'Intake arrives',
      text: 'The right questions for that practice, answered before the first call.',
    },
    {
      title: 'Engagement signed',
      text: 'Send the fee agreement; the client signs and pays the retainer online.',
    },
    {
      title: 'Work on the board',
      text: 'Each practice has its own stages, deadlines and document checklist.',
    },
    { title: 'Paid and closed', text: 'Invoices, payments and the full audit trail stay with the matter.' },
  ],
  setup: [
    {
      when: 'Day 1',
      title: 'Demo with your matters',
      text: 'We set up your practice areas and stages with you.',
    },
    {
      when: 'Days 2–5',
      title: 'Import your data',
      text: 'Clients, open matters and documents, imported free.',
    },
    { when: 'Week 2', title: 'Train your team', text: 'Live sessions for attorneys and staff.' },
    {
      when: 'Week 2',
      title: 'Invite your clients',
      text: 'They get a link, set a password and see their case.',
    },
  ],
  compare: [
    {
      group: 'Practice and cases',
      rows: [
        ['Practice areas', 'All 8', 'All 8', 'All 8'],
        ['Case boards and stages', '✓', '✓', '✓'],
        ['Custom case types and stages', '—', '✓', '✓'],
        ['Stage rules and automations', '—', '—', '✓'],
      ],
    },
    {
      group: 'Clients',
      rows: [
        ['Client logins', 'Free, unlimited', 'Free, unlimited', 'Free, unlimited'],
        ['Online booking and payment', '✓', '✓', '✓'],
        ['Intake by practice area', '✓', '✓', '✓'],
        ['Firm-branded client portal', '—', '—', '✓'],
      ],
    },
    {
      group: 'Team and control',
      rows: [
        ['Users', '1', '2–20', '2–20'],
        ['Roles and assignments', '—', '✓', '✓'],
        ['Audit log', '✓', '✓', '✓'],
        ['Conflict check', '—', '—', '✓'],
        ['E-signature', '—', '—', '✓'],
      ],
    },
    {
      group: 'Money and support',
      rows: [
        ['Invoices and online payments', '✓', '✓', '✓'],
        ['Reports', 'Basic', 'Firm dashboard', 'Advanced'],
        ['Onboarding', 'Self-serve', 'Live', 'Live'],
        ['Support', 'Email and chat', 'Email and chat', 'Priority'],
      ],
    },
  ],
  addons: [
    { icon: 'message-circle', title: 'Text messages', text: '$25 a month per 1,000 messages.' },
    {
      icon: 'database',
      title: 'Data import',
      text: 'Simple CSV import is free. Complex migrations are quoted.',
    },
    { icon: 'credit-card', title: 'Card payments', text: 'Stripe processing fees passed through at cost.' },
    {
      icon: 'building-2',
      title: 'Larger or branded firms',
      text: '20+ users, several offices or your own brand. Priced with you.',
    },
  ],
  security: [
    {
      icon: 'key-round',
      title: 'Access by role',
      text: 'Owners, attorneys, staff and clients each see only what their role allows.',
    },
    {
      icon: 'history',
      title: 'Every change logged',
      text: 'Who did what and when, on every matter and document.',
    },
    {
      icon: 'lock',
      title: 'Encrypted connections',
      text: 'Every page, upload and message travels over HTTPS.',
    },
    {
      icon: 'shield-check',
      title: 'Card data never touches us',
      text: 'Payments are handled by Stripe. Card numbers never reach our servers.',
    },
    {
      icon: 'download',
      title: 'Your data stays yours',
      text: 'Export clients, matters and documents when you need them.',
    },
    {
      icon: 'user-x',
      title: 'Instant removal',
      text: 'Remove a user and their access ends on their next request.',
    },
  ],
  faqs: {
    pricing: [
      ['Do clients pay anything?', 'No. Client logins are free and unlimited on every plan.'],
      ['Can I switch plans?', 'Yes, at any time. Changes apply from your next bill.'],
      ['Is there a contract?', 'Monthly plans cancel any time. Yearly plans cost less and lock your price.'],
      ['Is sales tax included?', 'No. Washington sales tax is added where it applies.'],
      ['When is Growth available?', "Join the waitlist and we'll tell you as soon as its features are live."],
      ['Do you offer a trial?', 'Founding firms get a 30-day guided pilot.'],
    ],
    client: [
      ['Do I need to download an app?', 'No. The portal works in any phone or computer browser.'],
      ['Is it free for me?', 'Yes. Your law firm covers the cost.'],
      ['Who can see my documents?', "Only your firm's team members on your matter, and you."],
      [
        'I forgot my password.',
        'Use "Forgot password" on the sign-in page and we\'ll email you a 6-digit code.',
      ],
    ],
    security: [
      [
        "Who can see a client's documents?",
        'Only team members assigned to that matter, people whose role allows it, and the client.',
      ],
      [
        'Can clients see internal notes?',
        'No. Internal notes and internal documents are never shown in the client portal.',
      ],
      [
        'Where is data hosted?',
        'In the United States. Ask us for the current hosting details in our security overview.',
      ],
      ['What happens if we leave?', "Export your clients, matters and documents first. We'll help."],
    ],
  },
  legal: {
    terms: {
      updated: 'November 29, 2026',
      sections: [
        {
          h: 'Who we are',
          p: 'Practice Portal provides practice management and client portal software to law firms. These terms apply to firms that subscribe and to the people they invite.',
        },
        {
          h: 'Your account',
          p: 'The firm is responsible for who it invites, the roles it gives them and keeping sign-in details private. Tell us right away if you think an account has been misused.',
        },
        {
          h: 'Your data',
          p: 'Your firm owns its client and matter data. We process it only to provide the service, and you can export it at any time.',
        },
        {
          h: 'Fees',
          p: 'Plans are billed per firm user, monthly or yearly, as shown on the pricing page. Client logins are free. Taxes are added where they apply.',
        },
        {
          h: 'Acceptable use',
          p: "Don't use the service for anything unlawful, to send spam, or to try to access data you aren't authorized to see.",
        },
        {
          h: 'Not legal advice',
          p: 'Practice Portal is software. It does not give legal advice, and attorneys remain responsible for their professional obligations.',
        },
        {
          h: 'Ending your plan',
          p: 'Monthly plans can be cancelled at any time and end at the close of the billing period. Export your data before your plan ends.',
        },
        {
          h: 'Changes',
          p: "If we change these terms in a way that matters, we'll tell account owners by email before the change takes effect.",
        },
      ],
    },
    privacy: {
      updated: 'November 29, 2026',
      sections: [
        {
          h: 'What we collect',
          p: 'Account details (name, email, role), the case information your firm and its clients add, and basic technical data such as browser type and sign-in times.',
        },
        {
          h: 'How we use it',
          p: 'To run the service, keep it secure, provide support and send service messages. We do not sell personal information.',
        },
        {
          h: 'Who can see it',
          p: 'People at your firm according to their role, the client on their own matter, and service providers we use to run the platform (hosting, email and Stripe for payments).',
        },
        {
          h: 'Payments',
          p: 'Card payments are processed by Stripe. Card numbers are never stored on our servers.',
        },
        {
          h: 'How long we keep it',
          p: "For as long as your firm's account is active, then as needed to meet legal obligations, after which it is deleted.",
        },
        {
          h: 'Your choices',
          p: 'Clients should contact their law firm to access or correct their information. Firms can export or delete data from their account, or ask us for help.',
        },
      ],
    },
  },
};
