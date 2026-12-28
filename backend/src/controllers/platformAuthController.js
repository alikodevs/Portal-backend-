import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import { Op } from 'sequelize';
import { z } from 'zod';
import PlatformAdminUser from '../models/PlatformAdminUser.js';
import { audit } from '../services/platformAuditService.js';
import {
  setPlatformSession,
  clearPlatformSession,
  hashToken,
  passwordProblem,
  requirePlatformAdmin,
  emailDomainProblem,
  getRequire2faRoles,
  mustEnable2fa,
} from '../middleware/platformAuthMiddleware.js';
import { HttpError, badRequest, handler, parse } from '../utils/platformHttp.js';
import { ROLE_LABEL, ROLE_PERMISSIONS } from '../utils/platformRbac.js';

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Wait 15 minutes and try again.' },
});

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export const login = handler(async (req, res) => {
  const body = parse(
    z.object({
      email: z.string().trim().toLowerCase().email(),
      password: z.string().min(1),
      code: z.string().trim().optional(),
    }),
    req.body
  );
  const u = await PlatformAdminUser.findOne({ where: { email: body.email } });
  const fail = new HttpError(401, "That email and password don't match.");
  if (!u || !u.passwordHash || u.status !== 'ACTIVE') {
    await bcrypt.compare(body.password, DUMMY_HASH);
    throw fail;
  }
  if (u.lockedUntil && new Date(u.lockedUntil) > new Date()) {
    throw new HttpError(
      429,
      `Too many failed attempts. Try again after ${new Date(u.lockedUntil).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/Los_Angeles',
      })} Pacific.`
    );
  }
  const ok = await bcrypt.compare(body.password, u.passwordHash);
  if (!ok) {
    const n = u.failedLogins + 1;
    await u.update({
      failedLogins: n,
      lockedUntil: n >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60000) : null,
    });
    throw fail;
  }
  if (u.totpEnabled) {
    if (!body.code) return res.json({ needsCode: true });
    const check = verifySync({ token: body.code.replace(/\s/g, ''), secret: u.totpSecret, epochTolerance: 30 });
    if (!check?.valid) {
      throw new HttpError(401, "That code didn't work. Use the current code from your authenticator app.");
    }
  }
  await u.update({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() });
  setPlatformSession(res, u);
  req.admin = { id: u.id, email: u.email, name: u.name, role: u.role, totpEnabled: u.totpEnabled };
  await audit(req, 'auth.login', 'admin', u.id, `${u.email} signed in`);
  res.json({ ok: true });
});

export const logout = (_req, res) => {
  clearPlatformSession(res);
  res.json({ ok: true });
};

export const me = (req, res) => {
  const a = req.admin;
  res.json({
    ...a,
    roleLabel: ROLE_LABEL[a.role],
    permissions: ROLE_PERMISSIONS[a.role],
    emailDomainProblem: emailDomainProblem(a.email),
    twoFactorRequired: getRequire2faRoles().includes(a.role),
  });
};

/** Updates your own name, and your email after confirming your password. */
export const updateMe = handler(async (req, res) => {
  const body = parse(
    z.object({
      name: z
        .string()
        .trim()
        .min(2, 'Enter your full name.')
        .max(80)
        .refine((n) => !/^platform( owner)?$/i.test(n), 'Enter your own name.'),
      email: z.string().trim().toLowerCase().email().optional(),
      password: z.string().optional(),
    }),
    req.body
  );
  const u = await PlatformAdminUser.findByPk(req.admin.id);
  const set = { name: body.name };
  if (body.email && body.email !== u.email) {
    const domain = emailDomainProblem(body.email);
    if (domain) throw badRequest(domain, { email: [domain] });
    if (!body.password || !u.passwordHash || !(await bcrypt.compare(body.password, u.passwordHash))) {
      throw badRequest('Enter your current password to change your email.', {
        password: ['Your current password is wrong.'],
      });
    }
    const existing = await PlatformAdminUser.findOne({ where: { email: body.email } });
    if (existing) {
      throw badRequest('Someone on the team already uses this email.', { email: ['Already in use.'] });
    }
    set.email = body.email;
    set.tokenVersion = u.tokenVersion + 1;
  }
  const row = await u.update(set);
  if (set.tokenVersion) setPlatformSession(res, row);
  await audit(
    req,
    'auth.profile_updated',
    'admin',
    u.id,
    set.email ? `${u.email} changed their email to ${set.email}` : `${row.email} updated their name`
  );
  res.json({ id: row.id, name: row.name, email: row.email, mustEnable2fa: mustEnable2fa(row) });
});

export const changePassword = handler(async (req, res) => {
  const body = parse(z.object({ current: z.string().min(1), next: z.string() }), req.body);
  const problem = passwordProblem(body.next);
  if (problem) throw badRequest(problem, { next: [problem] });
  const u = await PlatformAdminUser.findByPk(req.admin.id);
  if (!u || !u.passwordHash || !(await bcrypt.compare(body.current, u.passwordHash))) {
    throw badRequest('Your current password is wrong.', { current: ['Your current password is wrong.'] });
  }
  const row = await u.update({
    passwordHash: await bcrypt.hash(body.next, 12),
    tokenVersion: u.tokenVersion + 1,
  });
  setPlatformSession(res, row);
  await audit(req, 'auth.password_changed', 'admin', u.id, `${u.email} changed their password`);
  res.json({ ok: true });
});

export const setup2fa = handler(async (req, res) => {
  if (req.admin.totpEnabled) throw badRequest('Two-step verification is already on.');
  const secret = generateSecret();
  await PlatformAdminUser.update({ totpSecret: secret }, { where: { id: req.admin.id } });
  const uri = generateURI({ issuer: 'Practice Portal Admin', label: req.admin.email, secret });
  res.json({ secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) });
});

export const enable2fa = handler(async (req, res) => {
  const { code } = parse(z.object({ code: z.string().trim().min(6) }), req.body);
  const u = await PlatformAdminUser.findByPk(req.admin.id);
  const check = u?.totpSecret
    ? verifySync({ token: code.replace(/\s/g, ''), secret: u.totpSecret, epochTolerance: 30 })
    : { valid: false };
  if (!check?.valid) {
    throw badRequest("That code didn't work. Check your authenticator app's clock and try the newest code.");
  }
  await u.update({ totpEnabled: true });
  await audit(req, 'auth.2fa_enabled', 'admin', u.id, `${u.email} turned on two-step verification`);
  res.json({ ok: true });
});

export const disable2fa = handler(async (req, res) => {
  const { password } = parse(z.object({ password: z.string().min(1) }), req.body);
  if (getRequire2faRoles().includes(req.admin.role)) {
    throw badRequest("Your role requires two-step verification, so it can't be turned off.");
  }
  const u = await PlatformAdminUser.findByPk(req.admin.id);
  if (!u?.passwordHash || !(await bcrypt.compare(password, u.passwordHash))) {
    throw badRequest('Your password is wrong.');
  }
  await u.update({ totpEnabled: false, totpSecret: null });
  await audit(req, 'auth.2fa_disabled', 'admin', u.id, `${u.email} turned off two-step verification`);
  res.json({ ok: true });
});

export const getInvite = handler(async (req, res) => {
  const u = await PlatformAdminUser.findOne({
    where: {
      inviteTokenHash: hashToken(req.params.token),
      inviteExpires: { [Op.gt]: new Date() },
    },
  });
  if (!u) throw new HttpError(404, 'This invitation has expired or was already used. Ask for a new one.');
  res.json({ email: u.email, name: u.name });
});

export const acceptInvite = handler(async (req, res) => {
  const body = parse(
    z.object({ token: z.string().min(10), name: z.string().trim().min(1).max(80), password: z.string() }),
    req.body
  );
  const problem = passwordProblem(body.password);
  if (problem) throw badRequest(problem, { password: [problem] });
  const u = await PlatformAdminUser.findOne({
    where: {
      inviteTokenHash: hashToken(body.token),
      inviteExpires: { [Op.gt]: new Date() },
    },
  });
  if (!u) throw new HttpError(404, 'This invitation has expired or was already used. Ask for a new one.');
  const row = await u.update({
    name: body.name,
    passwordHash: await bcrypt.hash(body.password, 12),
    status: 'ACTIVE',
    inviteTokenHash: null,
    inviteExpires: null,
    lastLoginAt: new Date(),
  });
  setPlatformSession(res, row);
  req.admin = { id: row.id, email: row.email, name: row.name, role: row.role, totpEnabled: false };
  await audit(req, 'team.joined', 'admin', row.id, `${row.email} accepted their invitation`);
  res.json({ ok: true });
});
