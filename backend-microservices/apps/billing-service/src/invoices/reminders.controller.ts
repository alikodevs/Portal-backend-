import { Body, Controller, Param, Patch, Post, Req } from '@nestjs/common';
import { RequirePermission } from '@workspace/auth';
import { portalFields } from '@workspace/common';
import { InvoiceSchedulerService } from '../jobs/invoice-scheduler.service';

@Controller('api')
@RequirePermission('manage_billing')
export class RemindersController {
  constructor(private readonly jobs: InvoiceSchedulerService) {}

  @Post(['invoices/process-due-notifications', 'payments/reminders/process-due'])
  process(@Req() req: any, @Body() body: { force?: boolean }) {
    return this.jobs.processDue(req.user.tenant_id, body?.force === true);
  }

  @Post('payments/reminders')
  async create(
    @Req() req: any,
    @Body() body: { invoice_id: string; scheduled_date?: string; reminder_type?: string },
  ) {
    const tenantId = req.user.tenant_id;
    const date = body.scheduled_date ? new Date(body.scheduled_date) : new Date();
    const row = await this.jobs.schedule(tenantId, body.invoice_id, body.reminder_type || 'DUE_DATE_EMAIL', date);
    const emailDelivery =
      date <= new Date() ? await this.jobs.send(tenantId, row.id) : { success: false, reason: 'Scheduled' };
    return {
      success: true,
      data: { ...portalFields(row), emailDelivery, status: emailDelivery.success ? 'SENT' : row.status },
    };
  }

  @Patch('payments/reminders/:id/send')
  async send(@Req() req: any, @Param('id') id: string) {
    const emailDelivery = await this.jobs.send(req.user.tenant_id, id);
    return { success: emailDelivery.success, data: { emailDelivery } };
  }

  @Post('invoices/:id/request-payment')
  request(@Req() req: any, @Param('id') id: string) {
    return this.notice(req, id, { reminder_type: 'PAYMENT_REQUEST' });
  }

  @Post('invoices/:id/send-due-notice')
  async notice(@Req() req: any, @Param('id') id: string, @Body() body?: { reminder_type?: string }) {
    const tenantId = req.user.tenant_id;
    const row = await this.jobs.schedule(tenantId, id, body?.reminder_type || 'DUE_DATE_EMAIL', new Date());
    const emailDelivery = await this.jobs.send(tenantId, row.id);
    return { success: emailDelivery.success, data: { ...emailDelivery, emailDelivery } };
  }
}
