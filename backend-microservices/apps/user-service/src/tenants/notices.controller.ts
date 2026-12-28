import { Body, Controller, ForbiddenException, Headers, NotFoundException, Post } from '@nestjs/common';
import { Public } from '@workspace/auth';
import { bookingKey } from '@workspace/common';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';

export function smtpTransport(smtp: Record<string, any>) {
  const custom = Boolean(smtp.host);
  const host = custom ? smtp.host : process.env.SMTP_HOST;
  if (!host || smtp.enabled === false || (!custom && process.env.SMTP_ENABLED !== 'true')) return null;
  const user = custom ? smtp.user : process.env.SMTP_USER;
  const pass = custom ? smtp.pass : process.env.SMTP_PASS;
  return nodemailer.createTransport({
    host,
    port: Number(custom ? smtp.port || 587 : process.env.SMTP_PORT || 587),
    secure: custom ? Boolean(smtp.secure) : process.env.SMTP_SECURE === 'true',
    auth: user ? { user, pass } : undefined,
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 6000,
  });
}

@Public()
@Controller('internal/notices')
export class NoticesController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('appointment')
  async appointment(
    @Headers('x-service-key') key: string,
    @Body()
    input: {
      tenantId: string;
      clientId?: string;
      recipientEmail?: string;
      meetingLink?: string;
      dateTime: string;
      title: string;
      referenceNumber?: string;
    },
  ) {
    if (key !== bookingKey()) throw new ForbiddenException();
    const tenant = await this.prisma.tenant.findUnique({ where: { id: input.tenantId } });
    if (!tenant) throw new NotFoundException();
    let to = input.recipientEmail;
    if (input.clientId) {
      const client = await this.prisma.client.findFirst({ where: { id: input.clientId, tenantId: tenant.id } });
      if (!client?.emailNotifications) return { success: false, reason: 'Client email unavailable or disabled' };
      to = client.email;
    }
    if (!to) return { success: false, reason: 'No recipient' };
    const smtp = (tenant.branding as any)?.smtp || {};
    const transport = smtpTransport(smtp);
    if (!transport) return { success: false, reason: 'SMTP disabled' };
    const info = await transport.sendMail({
      from: smtp.from_email || smtp.from || process.env.MAIL_FROM,
      to,
      subject: input.title,
      text: [
        tenant.name,
        input.title,
        input.referenceNumber,
        new Date(input.dateTime).toUTCString(),
        input.meetingLink ? 'Join ' + input.meetingLink : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });
    return { success: true, messageId: info.messageId };
  }

  @Post('invoice')
  async invoice(
    @Headers('x-service-key') key: string,
    @Body()
    input: {
      tenantId: string;
      clientId: string;
      number: string;
      balance: string;
      dueDate?: string;
      force: boolean;
      type: string;
    },
  ) {
    if (key !== bookingKey()) throw new ForbiddenException();
    const { tenantId, clientId } = input;
    if (!tenantId || !clientId) throw new NotFoundException();
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, tenantId },
      select: { email: true, emailNotifications: true, tenant: { select: { name: true, branding: true } } },
    });
    if (!client?.email || !client.emailNotifications)
      return { success: false, reason: 'Client email unavailable or disabled' };
    const smtp = (client.tenant.branding as any)?.smtp || {};
    if (!input.force && !smtp.send_invoice_due_notices)
      return { success: false, reason: 'Scheduled notices disabled' };
    const transport = smtpTransport(smtp);
    if (!transport) return { success: false, reason: 'SMTP is disabled or not configured' };
    const label =
      input.type === 'PAYMENT_REQUEST'
        ? 'Payment requested'
        : input.type.includes('OVERDUE')
          ? 'Invoice overdue'
          : 'Invoice due';
    const invoice = String(input.number).replace(/[\r\n]/g, ' ');
    const text = [
      client.tenant.name,
      label + ' for invoice ' + invoice,
      'Outstanding balance ' + input.balance,
      input.dueDate ? 'Due ' + input.dueDate.slice(0, 10) : '',
      'Sign in to the client portal to view this invoice.',
    ]
      .filter(Boolean)
      .join('\n');
    const info = await transport.sendMail({
      to: client.email,
      from: smtp.from_email || smtp.from || process.env.MAIL_FROM,
      subject: label + ' - ' + invoice,
      text,
    });
    return { success: true, messageId: info.messageId };
  }
}
