export type Permission =
  | "firms:read" | "firms:write" | "users:read" | "users:write" | "billing:read" | "billing:write" | "plans:write"
  | "leads:read" | "leads:write" | "content:read" | "content:write" | "content:publish"
  | "support:read" | "support:write" | "team:manage" | "audit:read" | "settings:write"
  | "view_own_affiliates" | "manage_own_referrals" | "view_own_commissions" | "view_platform_plans" | "manage_affiliates";

export type Role = "OWNER" | "ADMIN" | "PLATFORM_ADMIN" | "SALES" | "SUPPORT" | "FINANCE" | "CONTENT";
export type Me = { id: string; email: string; name: string; role: Role; roleLabel: string; totpEnabled: boolean; permissions: Permission[]; mustEnable2fa?: boolean; twoFactorRequired?: boolean; emailDomainProblem?: string | null };
export type SetupGap = { key: string; title: string; text: string; to: string };

export type FirmStatus = "ONBOARDING" | "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
export type SubStatus = "INCOMPLETE" | "TRIALING" | "ACTIVE" | "PAST_DUE" | "PAUSED" | "CANCELED";
export type Interval = "MONTH" | "YEAR";

export type Plan = {
  id: string; code: string; name: string; tagline: string; monthlyPrice: number; yearlyPrice: number; features: string[];
  highlight: boolean; status: "ACTIVE" | "COMING_SOON" | "ARCHIVED"; sortOrder: number; minSeats: number; maxSeats: number | null;
  stripeProductId: string | null; stripeMonthlyPriceId: string | null; stripeYearlyPriceId: string | null; subscriptions?: number;
};

export type Subscription = {
  id: string; firmId: string; planId: string; plan: Plan; interval: Interval; seats: number; status: SubStatus;
  discountPercent: number; discountEndsAt: string | null; trialEndsAt: string | null; currentPeriodStart: string | null; currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean; startedAt: string; canceledAt: string | null; stripeSubscriptionId: string | null; mrr?: number;
  firm?: { id: string; name: string; founding: boolean; status: FirmStatus };
};

export type FirmUser = {
  id: string; firmId: string; name: string; email: string; role: "OWNER" | "ATTORNEY" | "STAFF" | "BILLING";
  status: "INVITED" | "ACTIVE" | "DISABLED"; barNumber: string | null; lastActiveAt: string | null; createdAt: string;
  firm?: { id: string; name: string; status: FirmStatus };
};

export type Invoice = {
  overdue?: boolean;
  id: string; firmId: string; number: string | null; amountDue: number; amountPaid: number; currency: string;
  status: "DRAFT" | "OPEN" | "PAID" | "VOID" | "UNCOLLECTIBLE"; dueDate: string | null; paidAt: string | null;
  periodStart: string | null; periodEnd: string | null; hostedUrl: string | null; pdfUrl: string | null; attemptCount: number;
  stripeInvoiceId: string | null; createdAt: string; firm?: { id: string; name: string };
};

export type Firm = {
  id: string; name: string; slug: string; status: FirmStatus; ownerName: string; ownerEmail: string; phone: string | null; website: string | null;
  city: string | null; state: string | null; size: string | null; practiceAreas: string[]; founding: boolean; trialEndsAt: string | null;
  tenantId: string | null; appUrl: string | null; stripeCustomerId: string | null; notes: string | null; createdAt: string; updatedAt: string;
  portalSyncedAt?: string | null; portalError?: string | null;
  subscription: Subscription | null; usersCount?: number; mrr: number;
};

export type AuditEntry = { id: string; summary: string; actorEmail: string | null; createdAt: string; entityType: string; entityId: string | null; action?: string };

export type FirmDetail = Firm & {
  foundingDiscountPercent?: number;
  users: FirmUser[]; invoices: Invoice[]; tickets: Ticket[]; leads: Lead[]; activity: AuditEntry[]; seatsUsed: number; stripeEnabled: boolean;
  stripeMode?: "test" | "live" | null; stripeWebhook?: boolean;
};

export type LeadStage = "NEW" | "CONTACTED" | "DEMO_SCHEDULED" | "PILOT" | "WON" | "LOST";
export type LeadKind = "DEMO" | "PILOT" | "WAITLIST" | "SECURITY_OVERVIEW" | "CONTACT";
export type Lead = {
  canDelete?: boolean;
  id: string; kind: LeadKind; stage: LeadStage; fullName: string; firmName: string; email: string; phone: string | null; firmSize: string | null;
  practiceAreas: string[]; preferredSlot: string | null; message: string | null; sourcePath: string | null; plan: string | null;
  ownerId: string | null; owner?: { id: string; name: string } | null; firmId: string | null; firm?: { id: string; name: string } | null;
  lostReason: string | null; nextStepAt: string | null; createdAt: string; updatedAt: string;
  notes?: { id: string; body: string; createdAt: string; author: { name: string } | null }[];
  related?: { id: string; kind: LeadKind; createdAt: string; stage: LeadStage }[];
};

export type TicketStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
export type Ticket = {
  id: string; number: number; firmId: string | null; firm?: { id: string; name: string; status?: FirmStatus } | null;
  requesterName: string; requesterEmail: string; subject: string; status: TicketStatus;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT"; category: "BILLING" | "TECHNICAL" | "ONBOARDING" | "ACCOUNT" | "OTHER";
  assigneeId: string | null; assignee?: { id: string; name: string } | null; createdAt: string; updatedAt: string;
  messages?: { id: string; body: string; fromCustomer: boolean; internal: boolean; createdAt: string; author: { name: string } | null }[];
};

export type TeamMember = {
  id: string; email: string; name: string; role: Role; roleLabel: string; status: "INVITED" | "ACTIVE" | "DISABLED";
  totpEnabled: boolean; lastLoginAt: string | null; createdAt: string; inviteExpires: string | null;
};

export type Overview = {
  mrr: number; arr: number; mrrChange: number | null; series: { month: string; mrr: number }[];
  payingFirms: number; seats?: number; arpa: number;
  firms: Record<string, number> & { total: number };
  setup?: SetupGap[];
  leads: {
    new30d: number; byStage: { stage: LeadStage; n: number }[]; won?: number; lost?: number; winRate: number | null;
    newest: { id: string; firmName: string | null; fullName: string; createdAt: string; kind?: LeadKind; firmSize?: string | null }[];
  };
  support: { open: number; urgent?: number };
  overdue: {
    total: number; count?: number;
    invoices: { id: string; firmId: string; firm?: { name: string }; amountDue: number; amountPaid?: number; dueDate?: string | null }[];
  };
  trialsEnding: { id: string; name: string; trialEndsAt: string; ownerName?: string }[];
  planMix: { plan: string; firms: number; seats?: number; mrr: number }[];
  activity?: AuditEntry[];
  founding?: { places: number; used: number; remaining: number };
};

export type SalesKpis = {
  totalReferrals: number;
  convertedFirms: number;
  estimatedMonthlyCommission: number;
  totalEarnedCommission: number;
  pendingCommission: number;
};

export type SalesProfile = {
  id: string;
  adminUserId: string;
  referralCode: string;
  referralLink: string;
  commissionRate: number;
  payoutMode: "INSTANT_SPLIT" | "ADMIN_APPROVAL" | string;
  status: "ACTIVE" | "SUSPENDED" | string;
  stripeAccountId?: string | null;
  stripeOnboardingComplete?: boolean;
  kpis: SalesKpis;
};

export type SalesReferral = {
  id: string;
  referralCode: string;
  status: string;
  attributedAt: string;
  lead?: { fullName?: string; email?: string; firmName?: string; stage?: string } | null;
  firm?: { id: string; name: string; status?: string } | null;
  subscription?: { planName: string; monthlyPrice: number; calculatedCommissionAmount: number } | null;
};

export type SalesCommission = {
  id: string;
  status: string;
  commissionAmount: number | string;
  createdAt: string;
  firm?: { id: string; name: string } | null;
};

export type SalesStripeStatus = {
  mode: "test" | "live" | null;
  connected: boolean;
  stripeOnboardingComplete: boolean;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
};

export type PortalStatus = { connected: boolean; canImport: boolean; unlinked: number };
