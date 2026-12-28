import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { AppLoggerService } from '@workspace/logger';

@Injectable()
export class MailService {
  private readonly transporter: nodemailer.Transporter | null;

  constructor(private readonly logger: AppLoggerService) {
    if (process.env.SMTP_ENABLED === 'true' && process.env.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 465),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      });
    } else {
      this.transporter = null;
    }
  }

  async sendEmail(to: string, subject: string, html: string) {
    if (!this.transporter) {
      this.logger.debug(`SMTP disabled; skipping email to ${to}: ${subject}`, 'MailService');
      return;
    }
    await this.transporter.sendMail({
      from: process.env.MAIL_FROM || 'noreply@serawitlaw.com',
      to,
      subject,
      html,
    });
  }
}
