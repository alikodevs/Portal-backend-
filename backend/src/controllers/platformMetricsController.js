import { fn, col, Op } from 'sequelize';
import PlatformAuditLog from '../models/PlatformAuditLog.js';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformInvoice from '../models/PlatformInvoice.js';
import PlatformLead from '../models/PlatformLead.js';
import PlatformPlan from '../models/PlatformPlan.js';
import PlatformSubscription from '../models/PlatformSubscription.js';
import PlatformTicket from '../models/PlatformTicket.js';
import { mrrCents, stripeEnabled } from '../services/platformBillingService.js';
import { mailEnabled } from '../services/platformMailService.js';
import { emailDomainProblem } from '../middleware/platformAuthMiddleware.js';
import { portalStatus } from '../services/platformProvisionService.js';
import { getSettings } from '../services/platformSettingsService.js';
import { handler } from '../utils/platformHttp.js';

const monthKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

export const overview = handler(async (req, res) => {
  const now = new Date();
  const subs = await PlatformSubscription.findAll({
    include: [
      { model: PlatformPlan, as: 'plan' },
      { model: PlatformFirm, as: 'firm', attributes: ['id', 'name', 'founding'] },
    ],
  });
  const mrr = subs.reduce((a, s) => a + mrrCents(s, s.plan, now), 0);
  const paying = subs.filter((s) => ['ACTIVE', 'PAST_DUE'].includes(s.status));
  const seats = paying.reduce((a, s) => a + s.seats, 0);

  const series = Array.from({ length: 12 }, (_, i) => {
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 10 + i, 1) - 1);
    const at = i === 11 ? now : end;
    const v = subs.reduce((a, s) => {
      const startedAt = new Date(s.startedAt);
      const canceledAt = s.canceledAt ? new Date(s.canceledAt) : null;
      const live = startedAt <= at && (!canceledAt || canceledAt > at) && ['ACTIVE', 'PAST_DUE', 'CANCELED'].includes(s.status);
      return live ? a + mrrCents({ ...s.toJSON(), status: 'ACTIVE' }, s.plan, at) : a;
    }, 0);
    return { month: monthKey(at), mrr: v };
  });
  const prev = series[10]?.mrr ?? 0;

  const firmCounts = await PlatformFirm.findAll({
    attributes: ['status', [fn('COUNT', col('id')), 'n']],
    group: ['status'],
    raw: true,
  });
  const fc = Object.fromEntries(firmCounts.map((r) => [r.status, Number(r.n)]));
  const since30 = new Date(Date.now() - 30 * 864e5);

  const leadStagesRaw = await PlatformLead.findAll({
    attributes: ['stage', [fn('COUNT', col('id')), 'n']],
    group: ['stage'],
    raw: true,
  });
  const leadStages = leadStagesRaw.map((r) => ({ stage: r.stage, n: Number(r.n) }));
  const newLeads = await PlatformLead.count({ where: { createdAt: { [Op.gte]: since30 } } });
  const openTickets = await PlatformTicket.count({ where: { status: { [Op.in]: ['OPEN', 'PENDING'] } } });
  const urgentTickets = await PlatformTicket.count({
    where: { status: { [Op.in]: ['OPEN', 'PENDING'] }, priority: { [Op.in]: ['HIGH', 'URGENT'] } },
  });

  const overdue = await PlatformInvoice.findAll({
    where: { status: 'OPEN', dueDate: { [Op.lt]: now } },
    include: [{ model: PlatformFirm, as: 'firm', attributes: ['id', 'name'] }],
    order: [['dueDate', 'DESC']],
    limit: 8,
  });
  const allOverdue = await PlatformInvoice.findAll({
    where: { status: 'OPEN', dueDate: { [Op.lt]: now } },
    attributes: ['amountDue', 'amountPaid'],
    raw: true,
  });
  const overdueTotal = allOverdue.reduce((sum, inv) => sum + ((Number(inv.amountDue) || 0) - (Number(inv.amountPaid) || 0)), 0);

  const trialsEnding = await PlatformFirm.findAll({
    where: { status: 'TRIAL', trialEndsAt: { [Op.lte]: new Date(Date.now() + 14 * 864e5) } },
    attributes: ['id', 'name', 'trialEndsAt', 'ownerName'],
    order: [['trialEndsAt', 'ASC']],
    limit: 8,
  });

  const newLeadsList = await PlatformLead.findAll({
    where: { stage: 'NEW' },
    order: [['createdAt', 'DESC']],
    limit: 6,
    attributes: ['id', 'firmName', 'fullName', 'kind', 'createdAt', 'firmSize'],
  });

  const activity = await PlatformAuditLog.findAll({
    order: [['createdAt', 'DESC']],
    limit: 12,
    attributes: ['id', 'summary', 'actorEmail', 'createdAt', 'entityType', 'entityId'],
  });

  const planMix = Object.values(
    paying.reduce((acc, s) => {
      const k = s.plan?.name || 'Plan';
      acc[k] ??= { plan: k, firms: 0, seats: 0, mrr: 0 };
      acc[k].firms++;
      acc[k].seats += s.seats;
      acc[k].mrr += mrrCents(s, s.plan, now);
      return acc;
    }, {})
  );

  const set = await getSettings();
  const foundingUsed = await PlatformFirm.count({
    where: { founding: true, status: { [Op.in]: ['ONBOARDING', 'TRIAL', 'ACTIVE', 'PAST_DUE'] } },
  });
  const won = await PlatformLead.count({ where: { stage: 'WON', firmId: { [Op.ne]: null } } });
  const lost = leadStages.find((l) => l.stage === 'LOST')?.n ?? 0;
  const closed = won + lost;

  const setup = [];
  if (!set.leadNotifyEmails.length && !set.supportEmail) {
    setup.push({
      key: 'recipients',
      title: 'No one gets demo requests or tickets',
      text: 'Add a lead-alert or support email.',
      to: '/platform/settings',
    });
  }
  const mailFrom = process.env.MAIL_FROM || process.env.SMTP_FROM || '';
  if (!mailEnabled) {
    setup.push({
      key: 'email',
      title: "Email isn't set up",
      text: "Invites, receipts and replies can't be sent.",
      to: '/platform/settings',
    });
  } else if (/@(gmail|googlemail|yahoo|outlook|hotmail|live|icloud|aol|proton(mail)?)\./i.test(mailFrom)) {
    setup.push({
      key: 'email-sender',
      title: 'Email goes out from a personal mailbox',
      text: 'Use an address on your company domain.',
      to: '/platform/settings',
    });
  }
  const unsynced = await PlatformPlan.count({ where: { status: 'ACTIVE', stripeProductId: null } });
  if (stripeEnabled && unsynced) {
    setup.push({
      key: 'stripe-plans',
      title: `${unsynced} ${unsynced === 1 ? "plan isn't" : "plans aren't"} in Stripe`,
      text: "Checkout links can't be created for them.",
      to: '/platform/plans',
    });
  }
  const unlinked = await PlatformFirm.count({ where: { tenantId: null } });
  if (unlinked) {
    setup.push({
      key: 'portal',
      title: `${unlinked} ${unlinked === 1 ? "firm isn't" : "firms aren't"} set up in the portal`,
      text: portalStatus().connected ? 'Open the firm to set it up.' : "The portal connection isn't configured yet.",
      to: '/platform/firms',
    });
  }
  if (emailDomainProblem(req.admin.email)) {
    setup.push({
      key: 'domain',
      title: "Your sign-in email isn't on the company domain",
      text: 'Change it in Settings.',
      to: '/platform/settings',
    });
  }
  if (!req.admin.totpEnabled) {
    setup.push({
      key: '2fa',
      title: 'Two-step verification is off',
      text: 'Turn it on for your account.',
      to: '/platform/settings',
    });
  }

  res.json({
    mrr,
    arr: mrr * 12,
    mrrChange: prev ? (mrr - prev) / prev : null,
    series,
    payingFirms: paying.length,
    seats,
    arpa: paying.length ? Math.round(mrr / paying.length) : 0,
    firms: { total: Object.values(fc).reduce((a, b) => a + b, 0), ...fc },
    leads: { new30d: newLeads, byStage: leadStages, won, lost, winRate: closed ? won / closed : null, newest: newLeadsList },
    setup,
    support: { open: openTickets, urgent: urgentTickets },
    overdue: { total: overdueTotal, invoices: overdue },
    trialsEnding,
    planMix,
    activity,
    founding: {
      places: set.foundingPlaces,
      used: foundingUsed,
      remaining: Math.max(0, set.foundingPlaces - foundingUsed),
    },
  });
});
