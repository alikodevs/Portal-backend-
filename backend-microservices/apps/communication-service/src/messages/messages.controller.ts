import { portalFields } from '@workspace/common';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import * as fs from 'node:fs';
import { StorageService } from '@workspace/storage';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { PushService } from '../push/push.service';

class CreateThreadDto {
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsString() initial_message?: string;
  @IsOptional() @IsUUID() client_id?: string;
  @IsOptional() @IsUUID() matter_id?: string;
}

class SendMessageDto {
  @IsOptional() @IsUUID() thread_id?: string;
  @IsString() text!: string;
  @IsOptional() @IsString() attachment_url?: string;
}

@Controller('api/messages')
export class MessagesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly storage: StorageService,
    private readonly pushService: PushService,
  ) {}

  @Post('attachments')
  @UseInterceptors(FileInterceptor('file'))
  async uploadAttachment(@Req() req: any, @UploadedFile() file: any) {
    if (!file) throw new BadRequestException('Attachment file is required');
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const url = await this.storage.saveLocal(tenantId, file.originalname, file.buffer);
    return { success: true, url, fileName: file.originalname };
  }

  @Get('attachments/:tenantFolder/:fileName')
  async downloadAttachment(
    @Param('tenantFolder') tenantFolder: string,
    @Param('fileName') fileName: string,
    @Res() res: any,
  ) {
    const filePath = this.storage.resolveSafePath(tenantFolder, fileName);
    if (!fs.existsSync(filePath)) throw new NotFoundException('Attachment not found');
    return res.sendFile(filePath);
  }

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  @Get('threads')
  async getThreads(@Req() req: any, @Query('client_id') clientId?: string, @Query('matter_id') matterId?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = { tenantId };
    if (clientId) where.clientId = clientId;
    if (matterId) where.matterId = matterId;
    if (this.isClient(req.user)) where.clientId = req.user.id;

    const threads = await this.prisma.messageThread.findMany({
      where,
      include: { messages: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });

    const oppositeSender = this.isClient(req.user) ? 'STAFF' : 'CLIENT';
    const formatted = threads.map((t) => {
      const unreadCount = t.messages.filter((m) => m.senderType === oppositeSender && !m.readAt).length;
      return {
        ...portalFields(t),
        unread_count: unreadCount,
        messages: t.messages.map((m) => ({
          ...portalFields(m),
          unread: m.senderType === oppositeSender && !m.readAt,
        })),
      };
    });

    const totalUnread = formatted.reduce((acc, t) => acc + t.unread_count, 0);
    return { success: true, count: formatted.length, unread_count: totalUnread, data: formatted };
  }

  @Post('threads')
  async createThread(@Req() req: any, @Body() dto: CreateThreadDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const clientId = this.isClient(req.user) ? req.user.id : dto.client_id;

    if (!clientId) throw new BadRequestException('A client is required');
    const thread = await this.prisma.$transaction(async (tx) => {
      const where = { tenantId, clientId, matterId: dto.matter_id ?? null };
      const key = JSON.stringify(where);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      const existing = await tx.messageThread.findFirst({ where });
      return existing || tx.messageThread.create({ data: { ...where, subject: dto.subject?.slice(0, 200) } });
    });
    if (dto.initial_message?.trim())
      await this.createMessage(req, thread.id, { text: dto.initial_message.trim().slice(0, 5000) });
    return { success: true, data: portalFields(thread) };
  }

  @Get('threads/:id')
  async getThreadById(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const thread = await this.prisma.messageThread.findFirst({
      where: { id, tenantId, ...(this.isClient(req.user) ? { clientId: req.user.id } : {}) },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!thread) throw new NotFoundException('Message thread not found');
    return { success: true, data: thread };
  }

  @Patch('threads/:id/read')
  async markThreadRead(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const oppositeSender = this.isClient(req.user) ? 'STAFF' : 'CLIENT';
    await this.prisma.message.updateMany({
      where: {
        tenantId,
        threadId: id,
        ...(this.isClient(req.user) ? { thread: { clientId: req.user.id } } : {}),
        senderType: oppositeSender,
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { success: true, message: 'Thread marked as read' };
  }

  @Post('threads/:threadId/messages')
  async sendInThread(@Req() req: any, @Param('threadId') threadId: string, @Body() dto: SendMessageDto) {
    return this.createMessage(req, threadId, dto);
  }

  @Post()
  async sendDirect(@Req() req: any, @Body() dto: SendMessageDto) {
    if (!dto.thread_id) throw new NotFoundException('thread_id is required');
    return this.createMessage(req, dto.thread_id, dto);
  }

  @Get(':threadId')
  async getMessagesByThread(@Req() req: any, @Param('threadId') threadId: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const messages = await this.prisma.message.findMany({
      where: { tenantId, threadId, ...(this.isClient(req.user) ? { thread: { clientId: req.user.id } } : {}) },
      orderBy: { createdAt: 'asc' },
    });
    return { success: true, count: messages.length, data: messages.map(portalFields) };
  }

  private async createMessage(req: any, threadId: string, dto: SendMessageDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const thread = await this.prisma.messageThread.findFirst({
      where: { id: threadId, tenantId, ...(this.isClient(req.user) ? { clientId: req.user.id } : {}) },
    });
    if (!thread) throw new NotFoundException('Message thread not found');

    const senderType = this.isClient(req.user) ? 'CLIENT' : 'STAFF';
    const message = await this.prisma.message.create({
      data: {
        tenantId,
        threadId,
        senderId: req.user.id,
        senderType,
        text: dto.text,
        attachmentUrl: dto.attachment_url ?? null,
      },
    });

    this.realtime.emitToThread(threadId, 'message.created', message);
    this.realtime.emitToTenant(tenantId, 'message.created', message);

    if (this.isClient(req.user)) {
      await this.pushService.sendToStaff(tenantId, 'New Client Message', dto.text.slice(0, 120), { threadId });
    } else if (thread.clientId) {
      await this.pushService.sendToUser(
        tenantId,
        thread.clientId,
        'New Message from Legal Team',
        dto.text.slice(0, 120),
        { threadId },
      );
    }
    return { success: true, data: portalFields(message) };
  }
}
