import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

export type Delivery = 'sent' | 'disabled' | 'failed' | 'demo';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter | null;

  constructor() {
    if (process.env.SMTP_ENABLED === 'true' && process.env.SMTP_HOST?.trim() &&
        Boolean(process.env.SMTP_USER) === Boolean(process.env.SMTP_PASS)) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 465),
        secure: process.env.SMTP_SECURE === 'true',
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      });
    } else {
      this.transporter = null;
    }
  }

  get enabled() { return this.transporter !== null; }

  async sendEmail(to: string, subject: string, html: string): Promise<Delivery> {
    if (!this.transporter) return 'disabled';
    if (/(?:@|\.)(?:test|invalid|example|localhost|example\.(?:com|org|net))$/i.test(to)) return 'demo';
    try {
      const result = await this.transporter.sendMail({
        from: process.env.MAIL_FROM || 'noreply@serawitlaw.com',
        to: { name: '', address: to },
        subject,
        html,
      });
      if (result.accepted?.length) return 'sent';
      this.logger.warn('SMTP accepted no recipients');
    } catch (error) {
      // SMTP responses can contain the address or authentication details.
      const code = (error as { code?: string })?.code;
      this.logger.warn(`SMTP delivery failed (${code && /^E[A-Z]{2,18}$/.test(code) ? code : 'unknown'})`);
    }
    return 'failed';
  }
}
