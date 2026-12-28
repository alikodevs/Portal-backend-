import { Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Req } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('api/notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  @Get()
  async getNotifications(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;

    if (this.isClient(req.user)) {
      where.recipientType = 'CLIENT';
      where.OR = [{ recipientId: req.user.id }, { recipientId: null }];
    } else {
      where.recipientType = 'STAFF';
    }

    const rows = await this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return { success: true, count: rows.length, data: rows };
  }

  @Patch('read-all')
  async markAllRead(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = { readAt: null };
    if (tenantId) where.tenantId = tenantId;

    if (this.isClient(req.user)) {
      where.recipientType = 'CLIENT';
      where.OR = [{ recipientId: req.user.id }, { recipientId: null }];
    } else {
      where.recipientType = 'STAFF';
    }

    await this.prisma.notification.updateMany({
      where,
      data: { readAt: new Date() },
    });

    return { success: true, message: 'All notifications marked as read' };
  }

  @Patch(':id/read')
  async markRead(@Param('id') id: string, @Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const row = await this.prisma.notification.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
    });
    if (!row) throw new NotFoundException('Notification not found');

    if (
      this.isClient(req.user) &&
      (row.recipientType !== 'CLIENT' || (row.recipientId && row.recipientId !== req.user.id))
    ) {
      throw new ForbiddenException('Access denied');
    }

    const updated = await this.prisma.notification.update({
      where: { id: row.id },
      data: { readAt: new Date() },
    });

    return { success: true, data: updated };
  }
}
