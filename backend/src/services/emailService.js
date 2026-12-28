import nodemailer from 'nodemailer';
import { Tenant } from '../models/index.js';

function toBool(val, fallback = false) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(clean)) return true;
    if (['false', '0', 'no', 'off'].includes(clean)) return false;
  }
  return fallback;
}

export class EmailService {
  /**
   * Resolve effective SMTP configuration for a tenant (DB branding.smtp -> env vars).
   */
  static async resolveSmtpConfig({ tenantId = null, tenant = null, override = null } = {}) {
    let resolvedTenant = tenant;
    if (!resolvedTenant) {
      if (tenantId) {
        resolvedTenant = await Tenant.findByPk(tenantId);
      }
      if (!resolvedTenant) {
        resolvedTenant = await Tenant.findOne({ order: [['created_at', 'ASC']] });
      }
    }

    const branding = (resolvedTenant && typeof resolvedTenant.branding === 'object' && resolvedTenant.branding) || {};
    const saved = (branding.smtp && typeof branding.smtp === 'object' && branding.smtp) || {};
    const ov = (override && typeof override === 'object' && override) || {};

    const host = String(ov.host || saved.host || process.env.SMTP_HOST || '').trim();
    const envHost = String(process.env.SMTP_HOST || '').trim();
    const serviceRaw =
      ov.service !== undefined
        ? ov.service
        : saved.service !== undefined
        ? saved.service
        : !host || host === envHost
        ? process.env.SMTP_SERVICE || ''
        : '';
    const service = String(serviceRaw || '').trim();
    const port = Number(ov.port ?? saved.port ?? process.env.SMTP_PORT ?? 587) || 587;
    const secure = toBool(
      ov.secure !== undefined ? ov.secure : saved.secure !== undefined ? saved.secure : process.env.SMTP_SECURE,
      port === 465
    );
    const user = String(ov.user || saved.user || process.env.SMTP_USER || '').trim();

    let pass = saved.pass || process.env.SMTP_PASS || '';
    if (ov.pass !== undefined && ov.pass !== '' && ov.pass !== '********') {
      pass = ov.pass;
    }

    const enabledRaw =
      ov.enabled !== undefined
        ? ov.enabled
        : saved.enabled !== undefined
        ? saved.enabled
        : process.env.SMTP_ENABLED;
    const enabled = enabledRaw !== undefined ? toBool(enabledRaw, !!host) : !!host;

    const from_name = String(
      ov.from_name ||
        saved.from_name ||
        process.env.MAIL_FROM_NAME ||
        process.env.SMTP_FROM_NAME ||
        resolvedTenant?.name ||
        'Practice Portal'
    ).trim();

    const from_email = String(
      ov.from_email ||
        saved.from_email ||
        process.env.MAIL_FROM ||
        process.env.SMTP_FROM_EMAIL ||
        user ||
        resolvedTenant?.contact_email ||
        'no-reply@legalpracticeportal.com'
    ).trim();

    const send_meeting_links = toBool(
      ov.send_meeting_links !== undefined ? ov.send_meeting_links : saved.send_meeting_links,
      true
    );
    const send_invoice_due_notices = toBool(
      ov.send_invoice_due_notices !== undefined ? ov.send_invoice_due_notices : saved.send_invoice_due_notices,
      true
    );
    const invoice_due_days_before = Math.max(
      0,
      Number(
        ov.invoice_due_days_before ??
          saved.invoice_due_days_before ??
          process.env.INVOICE_DUE_DAYS_BEFORE ??
          0
      ) || 0
    );

    return {
      tenant: resolvedTenant,
      enabled,
      service,
      host,
      port,
      secure,
      user,
      pass,
      from_name,
      from_email,
      send_meeting_links,
      send_invoice_due_notices,
      invoice_due_days_before,
    };
  }

  /**
   * Return a client-safe SMTP settings object (password masked).
   */
  static sanitizeConfigForClient(config) {
    return {
      enabled: !!config.enabled,
      service: config.service || '',
      host: config.host || '',
      port: config.port || 587,
      secure: !!config.secure,
      user: config.user || '',
      has_password: Boolean(config.pass),
      from_name: config.from_name || '',
      from_email: config.from_email || '',
      send_meeting_links: config.send_meeting_links !== false,
      send_invoice_due_notices: config.send_invoice_due_notices !== false,
      invoice_due_days_before: Number(config.invoice_due_days_before || 0),
    };
  }

  static createTransporter(config) {
    const isLocalHost = ['127.0.0.1', 'localhost', '::1'].includes(config.host);
    const rejectUnauthorized =
      process.env.SMTP_TLS_REJECT_UNAUTHORIZED === 'false' || isLocalHost ? false : true;

    const useService = config.service && (!config.host || config.host.toLowerCase().includes(config.service.toLowerCase()));
    const transportOptions = {
      ...(useService ? { service: config.service } : {}),
      host: config.host,
      port: config.port,
      secure: config.secure,
      tls: {
        rejectUnauthorized,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    };

    if (config.user) {
      transportOptions.auth = {
        user: config.user,
        pass: config.pass || '',
      };
    }

    return nodemailer.createTransport(transportOptions);
  }

  /**
   * Verify SMTP connectivity and optionally dispatch a test message.
   */
  static async testSmtpConnection({ tenantId = null, override = null, testRecipient = '' } = {}) {
    const config = await this.resolveSmtpConfig({ tenantId, override });
    if (!config.host) {
      return { success: false, message: 'SMTP host is required.' };
    }

    try {
      const transporter = this.createTransporter(config);
      await transporter.verify();

      let messageId = null;
      if (testRecipient && String(testRecipient).trim()) {
        const info = await transporter.sendMail({
          from: `"${config.from_name}" <${config.from_email}>`,
          to: String(testRecipient).trim(),
          subject: `SMTP Verification Test — ${config.from_name}`,
          text: `Your SMTP email configuration for ${config.from_name} (${config.host}:${config.port}) is active and working properly.`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
              <h2 style="margin: 0 0 12px; color: #0f172a;">SMTP Configuration Verified</h2>
              <p style="color: #334155; font-size: 14px; line-height: 1.6;">
                This test confirms that outgoing SMTP notifications for <strong>${config.from_name}</strong> are active via <code>${config.host}:${config.port}</code>.
              </p>
              <p style="color: #64748b; font-size: 12px; margin-top: 16px;">
                Automated consultation meeting link emails and due-date invoice notifications will use this configuration.
              </p>
            </div>
          `,
        });
        messageId = info.messageId;
      }

      return {
        success: true,
        verified: true,
        messageId,
        message: testRecipient
          ? `SMTP verified and test email sent to ${testRecipient}.`
          : 'SMTP server connection verified successfully.',
      };
    } catch (err) {
      console.error('[EmailService] SMTP verification failed:', err.message);
      return {
        success: false,
        verified: false,
        message: err.message || 'Failed to verify SMTP connection.',
      };
    }
  }

  /**
   * Send an email using the resolved SMTP configuration.
   */
  static async sendEmail({ to, subject, text, html, tenantId = null, tenant = null, override = null } = {}) {
    if (!to || !String(to).trim()) {
      return { success: false, skipped: true, reason: 'Recipient email address is missing' };
    }

    const config = await this.resolveSmtpConfig({ tenantId, tenant, override });
    if (!config.enabled || !config.host) {
      console.warn(`[EmailService] SMTP skipped for "${subject}" -> ${to} (SMTP disabled or host not configured)`);
      return {
        success: false,
        skipped: true,
        reason: 'SMTP server is not configured or disabled in Settings',
      };
    }

    try {
      const transporter = this.createTransporter(config);
      const info = await transporter.sendMail({
        from: `"${config.from_name}" <${config.from_email}>`,
        to: String(to).trim(),
        subject,
        text,
        html,
      });

      console.log(`[EmailService] Email sent (${info.messageId}) -> ${to} | Subject: ${subject}`);
      return {
        success: true,
        sent: true,
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
      };
    } catch (err) {
      console.error(`[EmailService] Failed sending "${subject}" to ${to}:`, err.message);
      return {
        success: false,
        sent: false,
        error: err.message || 'SMTP delivery failed',
      };
    }
  }
}

export default EmailService;

