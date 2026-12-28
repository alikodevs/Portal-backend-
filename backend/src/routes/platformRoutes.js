import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  enforcePlatformTwoFactor,
  requirePlatformAdmin,
  requirePlatformAdminHeader,
  requirePlatformPerm,
} from '../middleware/platformAuthMiddleware.js';
import { platformErrorHandler } from '../utils/platformHttp.js';

// Auth controller
import {
  login,
  loginLimiter,
  logout,
  me,
  updateMe,
  changePassword,
  setup2fa,
  enable2fa,
  disable2fa,
  getInvite,
  acceptInvite,
} from '../controllers/platformAuthController.js';

// Firm controller
import {
  listFirms,
  createFirm,
  getPortalStatus,
  retryFirmPortal,
  importFromPortal,
  getFirm,
  updateFirm,
  setFirmStatus,
  deleteFirm,
  addFirmUser,
  updateFirmUser,
  deleteFirmUser,
  upsertSubscription,
  cancelSubscription,
  resumeSubscription,
  firmCheckoutLink,
  firmPortalLink,
  recordInvoice,
} from '../controllers/platformFirmController.js';

// Billing controller
import {
  listInvoices,
  updateInvoice,
  listSubscriptions,
} from '../controllers/platformBillingController.js';

// Plan controller
import {
  listPlans,
  createPlan,
  updatePlan,
  syncPlanStripe,
  deletePlan,
} from '../controllers/platformPlanController.js';

// Lead controller
import {
  listLeads,
  getLead,
  createLead,
  updateLead,
  addLeadNote,
  convertLead,
  deleteLead,
} from '../controllers/platformLeadController.js';

// Support controller
import {
  listTickets,
  getTicket,
  createTicket,
  updateTicket,
  addTicketMessage,
} from '../controllers/platformSupportController.js';

// Content controller
import {
  listContent,
  saveContentDraft,
  discardDraft,
  publishContent,
  listReleases,
  restoreRelease,
} from '../controllers/platformContentController.js';

// Team controller
import {
  teamDirectory,
  listTeam,
  inviteTeamMember,
  reinviteTeamMember,
  updateTeamMember,
  resetTeamMember2fa,
} from '../controllers/platformTeamController.js';

// Metrics controller
import { overview } from '../controllers/platformMetricsController.js';

// Misc controller
import {
  listFirmUsers,
  listAuditLogs,
  getPlatformSettings,
  updatePlatformSettings,
} from '../controllers/platformMiscController.js';

// Public controller
import {
  getPublicSite,
  publicFormLimiter,
  submitPublicLead,
  submitPublicSupport,
} from '../controllers/platformPublicController.js';

export function createPlatformRouter() {
  const router = Router();
  router.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  // Health check
  router.get('/health', (_req, res) => res.json({ ok: true }));

  // Public routes (no auth)
  router.get('/public/site', getPublicSite);
  router.post('/public/leads', publicFormLimiter, submitPublicLead);
  router.post('/public/support', publicFormLimiter, submitPublicSupport);

  // Admin header required for all /admin/* mutations
  router.use('/admin', requirePlatformAdminHeader);

  // Auth routes (no session required except where noted)
  router.post('/admin/auth/login', loginLimiter, login);
  router.post('/admin/auth/logout', logout);
  router.get('/admin/auth/me', requirePlatformAdmin, me);
  router.patch('/admin/auth/me', requirePlatformAdmin, updateMe);
  router.post('/admin/auth/password', requirePlatformAdmin, changePassword);
  router.post('/admin/auth/2fa/setup', requirePlatformAdmin, setup2fa);
  router.post('/admin/auth/2fa/enable', requirePlatformAdmin, enable2fa);
  router.post('/admin/auth/2fa/disable', requirePlatformAdmin, disable2fa);
  router.get('/admin/auth/invite/:token', getInvite);
  router.post('/admin/auth/accept-invite', loginLimiter, acceptInvite);

  // All remaining admin routes require authentication + mandatory 2FA (if role requires it)
  const admin = express.Router();
  admin.use(requirePlatformAdmin);
  admin.use(enforcePlatformTwoFactor);

  // Metrics
  admin.get('/metrics/overview', requirePlatformPerm('firms:read'), overview);

  // Firms
  admin.get('/firms', requirePlatformPerm('firms:read'), listFirms);
  admin.post('/firms', requirePlatformPerm('firms:write'), createFirm);
  admin.get('/firms/portal/status', requirePlatformPerm('firms:read'), getPortalStatus);
  admin.post('/firms/import-portal', requirePlatformPerm('firms:write'), importFromPortal);
  admin.post('/firms/:id/portal', requirePlatformPerm('firms:write'), retryFirmPortal);
  admin.get('/firms/:id', requirePlatformPerm('firms:read'), getFirm);
  admin.patch('/firms/:id', requirePlatformPerm('firms:write'), updateFirm);
  admin.post('/firms/:id/status', requirePlatformPerm('firms:write'), setFirmStatus);
  admin.delete('/firms/:id', requirePlatformPerm('firms:write'), deleteFirm);
  admin.post('/firms/:id/users', requirePlatformPerm('users:write'), addFirmUser);
  admin.patch('/firms/:id/users/:userId', requirePlatformPerm('users:write'), updateFirmUser);
  admin.delete('/firms/:id/users/:userId', requirePlatformPerm('users:write'), deleteFirmUser);
  admin.put('/firms/:id/subscription', requirePlatformPerm('billing:write'), upsertSubscription);
  admin.post('/firms/:id/subscription/cancel', requirePlatformPerm('billing:write'), cancelSubscription);
  admin.post('/firms/:id/subscription/resume', requirePlatformPerm('billing:write'), resumeSubscription);
  admin.post('/firms/:id/checkout-link', requirePlatformPerm('billing:write'), firmCheckoutLink);
  admin.post('/firms/:id/portal-link', requirePlatformPerm('billing:write'), firmPortalLink);
  admin.post('/firms/:id/invoices', requirePlatformPerm('billing:write'), recordInvoice);

  // Users (cross-firm)
  admin.get('/users', requirePlatformPerm('users:read'), listFirmUsers);

  // Plans
  admin.get('/plans', requirePlatformPerm('billing:read'), listPlans);
  admin.post('/plans', requirePlatformPerm('plans:write'), createPlan);
  admin.patch('/plans/:id', requirePlatformPerm('plans:write'), updatePlan);
  admin.post('/plans/:id/sync-stripe', requirePlatformPerm('plans:write'), syncPlanStripe);
  admin.delete('/plans/:id', requirePlatformPerm('plans:write'), deletePlan);

  // Billing
  admin.get('/billing/invoices', requirePlatformPerm('billing:read'), listInvoices);
  admin.patch('/billing/invoices/:id', requirePlatformPerm('billing:write'), updateInvoice);
  admin.get('/billing/subscriptions', requirePlatformPerm('billing:read'), listSubscriptions);

  // Leads
  admin.get('/leads', requirePlatformPerm('leads:read'), listLeads);
  admin.get('/leads/:id', requirePlatformPerm('leads:read'), getLead);
  admin.post('/leads', requirePlatformPerm('leads:write'), createLead);
  admin.patch('/leads/:id', requirePlatformPerm('leads:write'), updateLead);
  admin.post('/leads/:id/notes', requirePlatformPerm('leads:write'), addLeadNote);
  admin.post('/leads/:id/convert', requirePlatformPerm('firms:write'), convertLead);
  admin.delete('/leads/:id', requirePlatformPerm('leads:write'), deleteLead);

  // Support
  admin.get('/support', requirePlatformPerm('support:read'), listTickets);
  admin.get('/support/:id', requirePlatformPerm('support:read'), getTicket);
  admin.post('/support', requirePlatformPerm('support:write'), createTicket);
  admin.patch('/support/:id', requirePlatformPerm('support:write'), updateTicket);
  admin.post('/support/:id/messages', requirePlatformPerm('support:write'), addTicketMessage);

  // Content
  admin.get('/content', requirePlatformPerm('content:read'), listContent);
  admin.put('/content/:key', requirePlatformPerm('content:write'), saveContentDraft);
  admin.post('/content/:key/discard', requirePlatformPerm('content:write'), discardDraft);
  admin.post('/content/publish', requirePlatformPerm('content:publish'), publishContent);
  admin.get('/content/releases', requirePlatformPerm('content:read'), listReleases);
  admin.post('/content/releases/:id/restore', requirePlatformPerm('content:write'), restoreRelease);

  // Team
  admin.get('/team/directory', teamDirectory);
  admin.get('/team', requirePlatformPerm('team:manage'), listTeam);
  admin.post('/team', requirePlatformPerm('team:manage'), inviteTeamMember);
  admin.post('/team/:id/reinvite', requirePlatformPerm('team:manage'), reinviteTeamMember);
  admin.patch('/team/:id', requirePlatformPerm('team:manage'), updateTeamMember);
  admin.post('/team/:id/reset-2fa', requirePlatformPerm('team:manage'), resetTeamMember2fa);

  // Audit
  admin.get('/audit', requirePlatformPerm('audit:read'), listAuditLogs);

  // Settings
  admin.get('/settings', requirePlatformPerm('billing:read'), getPlatformSettings);
  admin.put('/settings', requirePlatformPerm('settings:write'), updatePlatformSettings);

  router.use('/admin', admin);
  router.use(platformErrorHandler);
  return router;
}
