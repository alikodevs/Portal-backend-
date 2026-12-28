import { Op } from 'sequelize';
import { z } from 'zod';
import PlatformAdminUser from '../models/PlatformAdminUser.js';
import { audit } from '../services/platformAuditService.js';
import { sendMail } from '../services/platformMailService.js';
import {
  emailDomainProblem,
  newToken,
  hashToken,
  requirePlatformPerm,
} from '../middleware/platformAuthMiddleware.js';
import { HttpError, badRequest, handler, notFound, parse } from '../utils/platformHttp.js';
import { ROLE_LABEL } from '../utils/platformRbac.js';

const roles = ['OWNER', 'ADMIN', 'SALES', 'SUPPORT', 'FINANCE', 'CONTENT'];
const INVITE_DAYS = 7;
const getAdminUrl = () => process.env.ADMIN_URL || 'https://admin.practiceportal.alikohub.com';

const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  roleLabel: ROLE_LABEL[u.role],
  status: u.status,
  totpEnabled: u.totpEnabled,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
  inviteExpires: u.inviteExpires,
});

async function issueInvite(u, inviter) {
  const token = newToken();
  await u.update({
    inviteTokenHash: hashToken(token),
    inviteExpires: new Date(Date.now() + INVITE_DAYS * 864e5),
  });
  const url = `${getAdminUrl()}/accept-invite?token=${token}`;
  const sent = await sendMail(
    u.email,
    "You're invited to the Practice Portal admin dashboard",
    `${inviter} invited you to the Practice Portal admin dashboard.\n\nSet your password here (the link works for ${INVITE_DAYS} days):\n${url}\n\nIf you weren't expecting this, ignore this email.`
  );
  return { url, emailed: sent };
}

export const teamDirectory = handler(async (_req, res) => {
  const rows = await PlatformAdminUser.findAll({
    where: { status: 'ACTIVE' },
    order: [['name', 'ASC']],
    attributes: ['id', 'name', 'role'],
  });
  res.json(rows);
});

export const listTeam = handler(async (_req, res) => {
  const rows = await PlatformAdminUser.findAll({ order: [['createdAt', 'ASC']] });
  res.json(rows.map(publicUser));
});

export const inviteTeamMember = handler(async (req, res) => {
  const body = parse(
    z.object({
      email: z.string().trim().toLowerCase().email(),
      name: z.string().trim().min(1).max(80),
      role: z.enum(roles),
    }),
    req.body
  );
  if (body.role === 'OWNER' && req.admin.role !== 'OWNER') {
    throw new HttpError(403, 'Only an owner can invite another owner.');
  }
  const domain = emailDomainProblem(body.email);
  if (domain) throw badRequest(domain, { email: [domain] });
  const exists = await PlatformAdminUser.findOne({ where: { email: body.email } });
  if (exists) throw badRequest('Someone with this email is already on the team.', { email: ['Already on the team.'] });
  const u = await PlatformAdminUser.create({ ...body, status: 'INVITED' });
  const invite = await issueInvite(u, req.admin.name);
  await audit(req, 'team.invited', 'admin', u.id, `Invited ${u.email} as ${ROLE_LABEL[u.role]}`);
  res.status(201).json({ user: publicUser(u), inviteUrl: invite.url, emailed: invite.emailed });
});

export const reinviteTeamMember = handler(async (req, res) => {
  const u = await PlatformAdminUser.findByPk(req.params.id);
  if (!u) throw notFound('Team member');
  if (u.status !== 'INVITED') throw badRequest('This person has already joined.');
  const invite = await issueInvite(u, req.admin.name);
  await audit(req, 'team.reinvited', 'admin', u.id, `Sent a new invitation to ${u.email}`);
  res.json({ inviteUrl: invite.url, emailed: invite.emailed });
});

export const updateTeamMember = handler(async (req, res) => {
  const body = parse(
    z.object({
      role: z.enum(roles).optional(),
      status: z.enum(['ACTIVE', 'DISABLED']).optional(),
      name: z.string().trim().min(1).max(80).optional(),
    }),
    req.body
  );
  const u = await PlatformAdminUser.findByPk(req.params.id);
  if (!u) throw notFound('Team member');
  if (u.id === req.admin.id && (body.status === 'DISABLED' || (body.role && body.role !== u.role))) {
    throw badRequest("You can't change your own role or turn off your own access.");
  }
  if ((u.role === 'OWNER' || body.role === 'OWNER') && req.admin.role !== 'OWNER') {
    throw new HttpError(403, 'Only an owner can change an owner.');
  }
  if (u.role === 'OWNER' && (body.status === 'DISABLED' || (body.role && body.role !== 'OWNER'))) {
    const others = await PlatformAdminUser.count({
      where: { role: 'OWNER', status: 'ACTIVE', id: { [Op.ne]: u.id } },
    });
    if (!others) throw badRequest('There must always be at least one active owner.');
  }
  if (body.status === 'ACTIVE' && u.status === 'INVITED') {
    throw badRequest("This person hasn't accepted their invitation yet.");
  }
  const row = await u.update({
    ...body,
    tokenVersion: body.role || body.status ? u.tokenVersion + 1 : u.tokenVersion,
  });
  await audit(req, 'team.updated', 'admin', u.id, `Updated ${u.email}`, body);
  res.json(publicUser(row));
});

export const resetTeamMember2fa = handler(async (req, res) => {
  const u = await PlatformAdminUser.findByPk(req.params.id);
  if (!u) throw notFound('Team member');
  await u.update({ totpEnabled: false, totpSecret: null, tokenVersion: u.tokenVersion + 1 });
  await audit(req, 'team.2fa_reset', 'admin', u.id, `Reset two-step verification for ${u.email}`);
  res.json({ ok: true });
});
