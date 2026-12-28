import EmailService from './emailService.js';
import { resolvePortalBaseUrl } from '../utils/urlHelper.js';

function formatMoney(amount, currency = 'USD') {
  const num = Number(amount || 0);
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }).format(num);
  } catch {
    return `$${num.toFixed(2)}`;
  }
}

function formatDateTime(dateVal) {
  if (!dateVal) return 'Scheduled';
  try {
    return new Date(dateVal).toLocaleString('en-US', {
      dateStyle: 'full',
      timeStyle: 'short',
    });
  } catch {
    return String(dateVal);
  }
}

function formatDateOnly(dateVal) {
  if (!dateVal) return 'Due Upon Receipt';
  try {
    return new Date(dateVal).toLocaleDateString('en-US', {
      dateStyle: 'long',
    });
  } catch {
    return String(dateVal);
  }
}

/**
 * Multichannel Notification Service (SMTP Email + Logs)
 */
export class NotificationService {
  /**
   * Dispatches consultation meeting link email via SMTP
   */
  static async sendMeetingLinkEmail({ appointment, client, lead, tenant, force = false } = {}) {
    const recipientEmail = client?.email || lead?.email || appointment?.client?.email || appointment?.lead?.email;
    const recipientName =
      client?.full_name || lead?.full_name || appointment?.client?.full_name || appointment?.lead?.full_name || 'Client';

    if (!recipientEmail) {
      return { success: false, skipped: true, reason: 'Client/lead has no email address on file' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenantId: appointment?.tenant_id, tenant });
    if (!force && !config.send_meeting_links) {
      return { success: false, skipped: true, reason: 'Automatic meeting link emails are disabled' };
    }

    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const ref = appointment?.reference_number || 'Consultation';
    const dateStr = formatDateTime(appointment?.date_time);
    const meetingLink = appointment?.meeting_link || '';
    const formatLabel = appointment?.consultation_type || 'VIDEO';
    const portalBase = resolvePortalBaseUrl();

    const subject = meetingLink
      ? `Your Video Consultation Link (${ref}) — ${firmName}`
      : `Consultation Confirmation (${ref}) — ${firmName}`;

    const text = [
      `Hello ${recipientName},`,
      '',
      `Your legal consultation with ${firmName} is confirmed.`,
      `Reference #: ${ref}`,
      `Date & Time: ${dateStr}`,
      `Format: ${formatLabel}`,
      meetingLink ? `Join Video Meeting: ${meetingLink}` : '',
      `Client Portal: ${portalBase}/client/appointments`,
      '',
      `Please join a few minutes prior to your scheduled time.`,
      `Thank you,`,
      firmName,
    ]
      .filter(Boolean)
      .join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${firmName}</h2>
          <p style="margin: 4px 0 0; font-size: 13px; color: #cbd5e1;">Consultation &amp; Video Meeting Details</p>
        </div>
        <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
          <p style="margin-top: 0;">Hello <strong>${recipientName}</strong>,</p>
          <p>Your consultation is confirmed. Below are your session details:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 8px;">
            <tr>
              <td style="padding: 10px 14px; color: #64748b; font-size: 13px; border-bottom: 1px solid #e2e8f0;">Reference</td>
              <td style="padding: 10px 14px; font-weight: 600; font-family: monospace; border-bottom: 1px solid #e2e8f0;">${ref}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; color: #64748b; font-size: 13px; border-bottom: 1px solid #e2e8f0;">Date &amp; Time</td>
              <td style="padding: 10px 14px; font-weight: 600; border-bottom: 1px solid #e2e8f0;">${dateStr}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; color: #64748b; font-size: 13px;">Format</td>
              <td style="padding: 10px 14px; font-weight: 600;">${formatLabel}</td>
            </tr>
          </table>
          ${
            meetingLink
              ? `
            <div style="margin: 22px 0; text-align: center;">
              <a href="${meetingLink}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 6px; font-size: 14px;">
                Join Video Consultation
              </a>
              <p style="margin: 10px 0 0; font-size: 12px; color: #64748b; word-break: break-all;">
                Direct Link: <a href="${meetingLink}" style="color: #0f172a;">${meetingLink}</a>
              </p>
            </div>
          `
              : ''
          }
          <p style="font-size: 13px; color: #475569; margin-bottom: 0;">
            You can also view or manage your consultation anytime in your <a href="${portalBase}/client/appointments" style="color: #0f172a; font-weight: 600;">Client Portal</a>.
          </p>
        </div>
      </div>
    `;

    return EmailService.sendEmail({
      to: recipientEmail,
      subject,
      text,
      html,
      tenantId: appointment?.tenant_id,
      tenant: config.tenant,
    });
  }

  /**
   * Dispatches invoice due-date / payment reminder email via SMTP
   */
  static async sendInvoiceDueNotification({
    invoice,
    client,
    tenant,
    reminderType = 'DUE_DATE_EMAIL',
    force = false,
  } = {}) {
    const resolvedClient = client || invoice?.client;
    const recipientEmail = resolvedClient?.email;
    const recipientName = resolvedClient?.full_name || 'Client';

    if (!recipientEmail) {
      return { success: false, skipped: true, reason: 'Client has no email address on file' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenantId: invoice?.tenant_id, tenant });
    if (!force && !config.send_invoice_due_notices) {
      return { success: false, skipped: true, reason: 'Automatic invoice due-date emails are disabled' };
    }

    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const invNum = invoice?.invoice_number || (invoice?.id ? `INV-${invoice.id.slice(0, 8).toUpperCase()}` : 'Invoice');
    const amountFormatted = formatMoney(invoice?.amount, invoice?.currency || 'USD');
    const dueDateFormatted = formatDateOnly(invoice?.due_date);
    const portalBase = resolvePortalBaseUrl();
    const portalUrl = invoice?.id ? `${portalBase}/client/payments?invoice=${invoice.id}` : `${portalBase}/client/payments`;
    const isPaymentRequest = reminderType === 'PAYMENT_REQUEST';
    const isOverdue =
      !isPaymentRequest &&
      (reminderType === 'OVERDUE' ||
        invoice?.status === 'OVERDUE' ||
        (invoice?.due_date && new Date(invoice.due_date) < new Date(new Date().setHours(0, 0, 0, 0))));

    const items = Array.isArray(invoice?.line_items) ? invoice.line_items : [];
    const itemLinesText = items.map((i) => `- ${i.description}: ${formatMoney(i.amount, invoice?.currency)}`).join('\n');
    const itemRowsHtml = items
      .map(
        (i) => `
          <tr>
            <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #334155;">${i.description}</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: 600;">${formatMoney(i.amount, invoice?.currency)}</td>
          </tr>
        `
      )
      .join('');

    const subject = isPaymentRequest
      ? `Payment Request: Invoice ${invNum} (${amountFormatted}) — ${firmName}`
      : isOverdue
      ? `Payment Due Notice: Invoice ${invNum} (${amountFormatted}) — ${firmName}`
      : `Invoice ${invNum} Due ${dueDateFormatted} (${amountFormatted}) — ${firmName}`;

    const introText = isPaymentRequest
      ? `${firmName} has issued invoice ${invNum} and is requesting payment.`
      : `This is a reminder that invoice ${invNum} from ${firmName} is ${isOverdue ? 'past due' : 'due'}.`;

    const introHtml = isPaymentRequest
      ? `${firmName} has issued invoice <strong>${invNum}</strong>. Please review the details below and submit payment online.`
      : `Invoice <strong>${invNum}</strong> has reached its ${isOverdue ? 'due date and is currently overdue' : 'scheduled due date'}.`;

    const text = [
      `Hello ${recipientName},`,
      '',
      introText,
      `Amount Due: ${amountFormatted}`,
      `Due Date: ${dueDateFormatted}`,
      itemLinesText ? `\nItemized Breakdown:\n${itemLinesText}` : '',
      '',
      `Pay securely online via the Client Portal: ${portalUrl}`,
      '',
      `Thank you,`,
      firmName,
    ]
      .filter(Boolean)
      .join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${firmName}</h2>
          <p style="margin: 4px 0 0; font-size: 13px; color: #cbd5e1;">${isPaymentRequest ? 'Invoice &amp; Payment Request' : 'Invoice Payment Notification'}</p>
        </div>
        <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
          <p style="margin-top: 0;">Hello <strong>${recipientName}</strong>,</p>
          <p>
            ${introHtml}
          </p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border-radius: 8px;">
            <tr>
              <td style="padding: 10px 14px; color: #64748b; font-size: 13px; border-bottom: 1px solid #e2e8f0;">Invoice #</td>
              <td style="padding: 10px 14px; font-weight: 600; font-family: monospace; border-bottom: 1px solid #e2e8f0;">${invNum}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; color: #64748b; font-size: 13px; border-bottom: 1px solid #e2e8f0;">Amount Due</td>
              <td style="padding: 10px 14px; font-weight: 700; font-size: 16px; border-bottom: 1px solid #e2e8f0;">${amountFormatted}</td>
            </tr>
            <tr>
              <td style="padding: 10px 14px; color: #64748b; font-size: 13px;">Due Date</td>
              <td style="padding: 10px 14px; font-weight: 600;">${dueDateFormatted}</td>
            </tr>
          </table>
          ${
            itemRowsHtml
              ? `
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
              <thead>
                <tr style="background: #f1f5f9;">
                  <th style="padding: 8px 12px; text-align: left; color: #475569;">Description</th>
                  <th style="padding: 8px 12px; text-align: right; color: #475569;">Amount</th>
                </tr>
              </thead>
              <tbody>${itemRowsHtml}</tbody>
            </table>
          `
              : ''
          }
          <div style="margin: 22px 0; text-align: center;">
            <a href="${portalUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 24px; border-radius: 6px; font-size: 14px;">
              View &amp; Pay Invoice
            </a>
          </div>
          <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">
            If you have already submitted payment, please disregard this automated reminder.
          </p>
        </div>
      </div>
    `;

    return EmailService.sendEmail({
      to: recipientEmail,
      subject,
      text,
      html,
      tenantId: invoice?.tenant_id,
      tenant: config.tenant,
    });
  }

  /**
   * Dispatches consultation booking notification
   */
  static async notifyBookingRequested({ appointment, client, lead, tenant }) {
    const recipientEmail = client?.email || lead?.email;
    const recipientName = client?.full_name || lead?.full_name || 'Client';

    console.log(`[Notification] BOOKING_REQUESTED for ${recipientEmail} (${recipientName}) ref: ${appointment.reference_number}`);
    if (appointment?.meeting_link) {
      return this.sendMeetingLinkEmail({ appointment, client, lead, tenant });
    }
    return { success: true };
  }

  /**
   * Dispatches consultation confirmation notification with meeting link
   */
  static async notifyBookingConfirmed({ appointment, client, lead, tenant }) {
    const recipientEmail = client?.email || lead?.email;
    console.log(`[Notification] BOOKING_CONFIRMED for ${recipientEmail} | meeting_link=${appointment?.meeting_link || 'none'}`);
    return this.sendMeetingLinkEmail({ appointment, client, lead, tenant });
  }

  /**
   * Dispatches reschedule proposal notification
   */
  static async notifyRescheduleProposed({ appointment, proposedBy, client, lead, tenant }) {
    const targetEmail = proposedBy === 'CLIENT' ? tenant?.contact_email : (client?.email || lead?.email);
    console.log(`[Notification] RESCHEDULE_PROPOSED for ${targetEmail || 'staff'} by ${proposedBy}`);
    if (!targetEmail) return { success: true, skipped: true };

    const ref = appointment?.reference_number || 'Consultation';
    const proposedStr = formatDateTime(appointment?.proposed_date_time);
    return EmailService.sendEmail({
      to: targetEmail,
      subject: `Reschedule Proposed (${ref})`,
      text: `A new consultation time (${proposedStr}) has been proposed by ${proposedBy} for reference ${ref}.`,
      html: `<p>A new consultation time (<strong>${proposedStr}</strong>) has been proposed by <strong>${proposedBy}</strong> for reference <code>${ref}</code>.</p>`,
      tenantId: appointment?.tenant_id,
      tenant,
    });
  }

  /**
   * Dispatches 24h consultation reminder with Jitsi link
   */
  static async sendAppointmentReminderEmail({ appointment, client, lead, tenant } = {}) {
    const resolvedClient = client || appointment?.client;
    if (resolvedClient && resolvedClient.email_notifications === false) {
      return { success: false, skipped: true, reason: 'Client opted out of email notifications' };
    }
    const recipientEmail = resolvedClient?.email || lead?.email || appointment?.lead?.email;
    const recipientName = resolvedClient?.full_name || lead?.full_name || appointment?.lead?.full_name || 'Client';
    if (!recipientEmail) {
      return { success: false, skipped: true, reason: 'Recipient email missing' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenantId: appointment?.tenant_id, tenant });
    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const ref = appointment?.reference_number || 'Consultation';
    const dateStr = formatDateTime(appointment?.date_time);
    const meetingLink = appointment?.meeting_link || '';
    const portalBase = resolvePortalBaseUrl();

    const subject = `Reminder: Upcoming Consultation (${ref}) — ${firmName}`;
    const text = [
      `Hello ${recipientName},`,
      '',
      `This is a reminder of your upcoming consultation with ${firmName}.`,
      `Reference #: ${ref}`,
      `Date & Time: ${dateStr}`,
      meetingLink ? `Join Video Meeting: ${meetingLink}` : '',
      `Client Portal: ${portalBase}/client/appointments`,
    ]
      .filter(Boolean)
      .join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${firmName}</h2>
          <p style="margin: 4px 0 0; font-size: 13px; color: #cbd5e1;">Upcoming Consultation Reminder</p>
        </div>
        <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
          <p style="margin-top: 0;">Hello <strong>${recipientName}</strong>,</p>
          <p>Your legal consultation (<code>${ref}</code>) is scheduled for <strong>${dateStr}</strong>.</p>
          ${
            meetingLink
              ? `<p style="margin: 18px 0;"><a href="${meetingLink}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;padding:10px 20px;border-radius:6px;">Join Video Consultation</a></p>`
              : ''
          }
          <p style="font-size: 12px; color: #64748b;">Manage in your <a href="${portalBase}/client/appointments">Client Portal</a>.</p>
        </div>
      </div>
    `;

    return EmailService.sendEmail({
      to: recipientEmail,
      subject,
      text,
      html,
      tenantId: appointment?.tenant_id,
      tenant: config.tenant,
    });
  }

  /**
   * Dispatches document review notification when staff approves or requests revision
   */
  static async sendDocumentStatusEmail({ document, client, tenant } = {}) {
    if (client && client.email_notifications === false) {
      return { success: false, skipped: true, reason: 'Client opted out of email notifications' };
    }
    const recipientEmail = client?.email || document?.client?.email;
    const recipientName = client?.full_name || document?.client?.full_name || 'Client';
    if (!recipientEmail) {
      return { success: false, skipped: true, reason: 'Client email missing' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenantId: document?.tenant_id, tenant });
    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const portalUrl = `${resolvePortalBaseUrl()}/client/documents`;
    const isRevision = document?.status === 'NEEDS_REVISION';

    const subject = isRevision
      ? `Action Required: Document Revision Needed (${document?.file_name}) — ${firmName}`
      : `Document Approved (${document?.file_name}) — ${firmName}`;

    const text = [
      `Hello ${recipientName},`,
      '',
      isRevision
        ? `Your attorney reviewed "${document?.file_name}" and requested a revision.`
        : `Your document "${document?.file_name}" has been approved by your legal team.`,
      document?.staff_comment ? `Attorney Comment: ${document.staff_comment}` : '',
      `Open Client Portal: ${portalUrl}`,
    ]
      .filter(Boolean)
      .join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; background: #ffffff;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${firmName}</h2>
          <p style="margin: 4px 0 0; font-size: 13px; color: #cbd5e1;">Document Review Update</p>
        </div>
        <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.6;">
          <p style="margin-top: 0;">Hello <strong>${recipientName}</strong>,</p>
          <p>${
            isRevision
              ? `Your attorney reviewed <strong>${document?.file_name}</strong> and requested a revision.`
              : `Your uploaded document <strong>${document?.file_name}</strong> has been approved.`
          }</p>
          ${
            document?.staff_comment
              ? `<div style="padding:12px;border-left:3px solid #dc2626;background:#fef2f2;color:#991b1b;margin:14px 0;font-size:13px;"><strong>Attorney Note:</strong> ${document.staff_comment}</div>`
              : ''
          }
          <p style="margin-top: 18px;"><a href="${portalUrl}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;padding:10px 20px;border-radius:6px;">Open Documents</a></p>
        </div>
      </div>
    `;

    return EmailService.sendEmail({
      to: recipientEmail,
      subject,
      text,
      html,
      tenantId: document?.tenant_id,
      tenant: config.tenant,
    });
  }

  /**
   * Dispatches matter stage milestone notification to client
   */
  static async sendStageUpdateEmail({ matter, client, tenant, oldStage, newStage } = {}) {
    if (client && client.email_notifications === false) {
      return { success: false, skipped: true, reason: 'Client opted out of email notifications' };
    }
    const recipientEmail = client?.email;
    const recipientName = client?.full_name || 'Client';
    if (!recipientEmail) {
      return { success: false, skipped: true, reason: 'Client email missing' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenantId: matter?.tenant_id, tenant });
    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const portalUrl = `${resolvePortalBaseUrl()}/client/status`;
    const subject = `Case Progress Update: ${matter?.title} (${newStage}) — ${firmName}`;

    return EmailService.sendEmail({
      to: recipientEmail,
      subject,
      text: `Hello ${recipientName},\n\nYour case "${matter?.title}" moved from ${oldStage || 'INTAKE'} to ${newStage}.\n\nView progress in your Client Portal: ${portalUrl}`,
      html: `<p>Hello <strong>${recipientName}</strong>,</p><p>Your case <strong>${matter?.title}</strong> moved from <code>${oldStage || 'INTAKE'}</code> to <strong>${newStage}</strong>.</p><p><a href="${portalUrl}">View Case Timeline</a></p>`,
      tenantId: matter?.tenant_id,
      tenant: config.tenant,
    });
  }

  /**
   * Dispatches staff portal access & login credentials email via SMTP
   */
  static async sendStaffCredentialsEmail({ employee, password, role, department, tenant } = {}) {
    if (!employee || !employee.email) {
      return { success: false, skipped: true, reason: 'Employee email is missing' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenantId: employee?.tenant_id, tenant });
    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const baseUrl = resolvePortalBaseUrl();
    const loginUrl = `${baseUrl.replace(/\/$/, '')}/firm-login`;

    const recipientName = employee.full_name || 'Team Member';
    const staffRole = role || employee.role || 'Staff Member';
    const deptStr = department || employee.department || 'General Practice';

    const subject = `Your Staff Portal Credentials — ${firmName}`;
    const text = `Hello ${recipientName},

Welcome to the team at ${firmName}. Your staff portal account has been created with access to the internal practice management platform.

Your Login Credentials:
- Portal URL: ${loginUrl}
- Login Email: ${employee.email}
- Password: ${password || '(Configured by Administrator)'}
- Assigned Role: ${staffRole}
- Department: ${deptStr}

Please sign in at ${loginUrl} to access your assigned cases, client communications, and workflows.

Best regards,
${firmName} Administration`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 32px 24px; background-color: #0b1120; color: #f8fafc; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
        <div style="border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 20px; margin-bottom: 24px;">
          <h1 style="color: #f59e0b; font-size: 20px; font-weight: 700; margin: 0 0 6px;">${firmName}</h1>
          <p style="color: #94a3b8; font-size: 13px; margin: 0;">Internal Staff & Practice Portal</p>
        </div>

        <p style="font-size: 15px; line-height: 1.6; color: #e2e8f0; margin: 0 0 16px;">
          Hello <strong>${recipientName}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #cbd5e1; margin: 0 0 24px;">
          Your staff credentials have been configured for the firm portal. You can now log in to manage your assigned matters, documents, and client communications.
        </p>

        <div style="background-color: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
          <h2 style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #f59e0b; margin: 0 0 14px; font-weight: 700;">Account Credentials</h2>
          <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
            <tr>
              <td style="padding: 6px 0; color: #94a3b8; width: 130px;">Login Email:</td>
              <td style="padding: 6px 0; color: #ffffff; font-weight: 600; font-family: monospace;">${employee.email}</td>
            </tr>
            ${password ? `
            <tr>
              <td style="padding: 6px 0; color: #94a3b8;">Password:</td>
              <td style="padding: 6px 0; color: #38bdf8; font-weight: 700; font-family: monospace; font-size: 14px;">${password}</td>
            </tr>
            ` : ''}
            <tr>
              <td style="padding: 6px 0; color: #94a3b8;">Role:</td>
              <td style="padding: 6px 0; color: #e2e8f0; font-weight: 600;">${staffRole}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #94a3b8;">Department:</td>
              <td style="padding: 6px 0; color: #e2e8f0;">${deptStr}</td>
            </tr>
          </table>
        </div>

        <div style="text-align: center; margin: 28px 0;">
          <a href="${loginUrl}" style="background-color: #f59e0b; color: #020617; font-weight: 700; padding: 12px 28px; text-decoration: none; border-radius: 8px; font-size: 14px; display: inline-block;">
            Sign In to Staff Portal
          </a>
        </div>

        <p style="font-size: 12px; line-height: 1.5; color: #64748b; margin: 24px 0 0; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px;">
          For security, please keep these credentials confidential. You can update your password once signed into your staff settings.
        </p>
      </div>
    `;

    return EmailService.sendEmail({
      to: employee.email,
      subject,
      text,
      html,
      tenantId: employee.tenant_id,
      tenant: config.tenant,
    });
  }

  /**
   * Dispatches password reset verification code email via SMTP
   */
  static async sendPasswordResetCodeEmail({ email, code, name, userType = 'staff', tenant } = {}) {
    if (!email) {
      return { success: false, skipped: true, reason: 'Email address is missing' };
    }

    const config = await EmailService.resolveSmtpConfig({ tenant });
    const firmName = config.from_name || tenant?.name || 'Practice Portal';
    const recipientName = name || 'User';

    const subject = `Your Password Reset Verification Code: ${code} — ${firmName}`;
    const text = `Hello ${recipientName},

We received a request to reset the password for your ${firmName} account (${email}).

Your 6-digit verification code is:

  ${code}

This verification code will expire in 15 minutes.

If you did not request this password reset, you can safely ignore this email. Your password will remain unchanged.

Best regards,
${firmName} Security Team`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 32px 24px; background-color: #0b1120; color: #f8fafc; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1);">
        <div style="border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 18px; margin-bottom: 24px;">
          <h1 style="color: #f59e0b; font-size: 20px; font-weight: 700; margin: 0 0 6px;">${firmName}</h1>
          <p style="color: #94a3b8; font-size: 13px; margin: 0;">Account Security &amp; Password Reset</p>
        </div>

        <p style="font-size: 15px; line-height: 1.6; color: #e2e8f0; margin: 0 0 16px;">
          Hello <strong>${recipientName}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #cbd5e1; margin: 0 0 20px;">
          We received a request to reset the password for your account associated with <strong>${email}</strong>. Use the verification code below to complete your reset:
        </p>

        <div style="background-color: #1e293b; border: 2px dashed #f59e0b; border-radius: 10px; padding: 24px; text-align: center; margin: 24px 0;">
          <span style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #94a3b8; display: block; margin-bottom: 8px;">Verification Code</span>
          <span style="font-size: 36px; font-weight: 800; letter-spacing: 0.25em; color: #f59e0b; font-family: monospace; display: block;">${code}</span>
          <span style="font-size: 12px; color: #94a3b8; display: block; margin-top: 8px;">Valid for 15 minutes</span>
        </div>

        <p style="font-size: 13px; line-height: 1.6; color: #94a3b8; margin: 20px 0 0;">
          If you did not request a password reset, please ignore this email or reach out to our administration if you have concerns.
        </p>

        <p style="font-size: 12px; line-height: 1.5; color: #64748b; margin: 24px 0 0; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px;">
          This is an automated security notification. Do not reply directly to this email.
        </p>
      </div>
    `;

    return EmailService.sendEmail({
      to: email,
      subject,
      text,
      html,
      tenant: config.tenant,
    });
  }
}

export default NotificationService;
