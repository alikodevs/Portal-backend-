import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { TeamController, hashInvite } from '../src/admin/team.controller';
import { type Actor, stripeStatus } from '../src/admin/common';
import { MailService } from '../src/mail/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { StripeBillingService } from '../src/billing/stripe-billing.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const original = process.env;
const sendMail = jest.fn();
const actor = { user: { id: 'owner', role: 'OWNER' } } as Actor;
const input = { name: 'Invitee', email: 'invitee@firm.org', role: 'SUPPORT' };
const users = {
  create: jest.fn(),
  update: jest.fn(),
  findUniqueOrThrow: jest.fn().mockResolvedValue({ ...input, status: 'INVITED' }),
};
const controller = () => new TeamController({ platformAdminUser: users } as unknown as PrismaService, new MailService());

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { SMTP_ENABLED: 'true', SMTP_HOST: 'mail.example.test', FRONTEND_URL: 'https://portal.example.test' };
  (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });
});
afterEach(() => {
  process.env = original;
  jest.restoreAllMocks();
});

it('persists a hash and emails the new single-use link on both invite and reinvite', async () => {
  sendMail.mockResolvedValue({ accepted: [input.email] });
  const team = controller();
  const first = await team.create(input, actor);
  const second = await team.resend('staff', actor);
  expect(first.inviteUrl).not.toBe(second.inviteUrl);
  for (const [index, result] of [first, second].entries()) {
    expect(result).toMatchObject({ emailed: true, delivery: 'sent' });
    const token = new URL(result.inviteUrl).searchParams.get('token')!;
    const { data } = [users.create, users.update][index].mock.calls[0][0];
    expect(data.inviteHash).toBe(hashInvite(token));
    expect(sendMail).toHaveBeenNthCalledWith(index + 1, expect.objectContaining({
      to: { name: '', address: input.email },
      html: expect.stringContaining(result.inviteUrl),
    }));
  }
});

it('preserves a private link and logs only a safe code on SMTP failure', async () => {
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  sendMail.mockRejectedValueOnce(Object.assign(new Error('sensitive details'), { code: 'EAUTH' }));
  const result = await controller().create(input, actor);
  expect(result).toMatchObject({ emailed: false, delivery: 'failed', inviteUrl: expect.stringContaining('token=') });
  expect(warn).toHaveBeenCalledWith('SMTP delivery failed (EAUTH)');
});

it('does not mark a rejected message as sent', async () => {
  sendMail.mockResolvedValueOnce({ accepted: [] });
  expect((await controller().create(input, actor)).emailed).toBe(false);
});

it('never sends to demo recipients or through disabled SMTP', async () => {
  expect((await controller().create({ ...input, email: 'sales@example.test' }, actor)).delivery).toBe('demo');
  process.env.SMTP_ENABLED = 'false';
  expect((await controller().create(input, actor)).delivery).toBe('disabled');
  expect(sendMail).not.toHaveBeenCalled();
});

it('never sends if the invite cannot be saved', async () => {
  users.create.mockRejectedValueOnce(new Error('duplicate'));
  await expect(controller().create(input, actor)).rejects.toThrow('duplicate');
  expect(sendMail).not.toHaveBeenCalled();
});

it('treats placeholder credentials as disabled and rejects unsigned events', () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_change_me';
  process.env.STRIPE_PLATFORM_WEBHOOK_SECRET = 'whsec_change_me';
  expect(stripeStatus()).toEqual({ stripeEnabled: false, stripeMode: null, stripeWebhook: false });
  process.env.STRIPE_SECRET_KEY = 'sk_test_' + 'x'.repeat(25);
  expect(stripeStatus()).toEqual({ stripeEnabled: true, stripeMode: 'test', stripeWebhook: false });
  const billing = new StripeBillingService();
  expect(() => billing.constructWebhookEvent(Buffer.from('{}'), '')).toThrow('not configured');
  process.env.STRIPE_PLATFORM_WEBHOOK_SECRET = 'whsec_' + 'x'.repeat(32);
  expect(() => billing.constructWebhookEvent(Buffer.from('{}'), 'invalid')).toThrow('Invalid Stripe webhook');
});
