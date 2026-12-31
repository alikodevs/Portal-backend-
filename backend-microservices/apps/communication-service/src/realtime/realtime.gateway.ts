import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AppLoggerService } from '@workspace/logger';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';

@WebSocketGateway({ cors: { origin: '*', credentials: true }, namespace: '/ws' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly pushService: PushService,
    private readonly logger: AppLoggerService,
  ) {}

  async handleConnection(client: Socket) {
    const rawToken =
      (client.handshake.auth?.token as string) ||
      (client.handshake.headers?.authorization as string)?.replace(/^Bearer\s+/i, '');

    if (!rawToken) {
      client.disconnect(true);
      return;
    }

    try {
      const user = await this.jwtService.verifyAsync(rawToken);
      if (user.user_type === 'staff' && user.aal !== 'aal2') {
        client.disconnect(true);
        return;
      }
      client.data.user = user;
      const tenantId = user.tenant_id;
      if (tenantId) {
        await client.join(`tenant:${tenantId}`);
        const roleRoom = user.role === 'CLIENT' || user.user_type === 'client' ? 'CLIENT' : 'STAFF';
        await client.join(`role:${tenantId}:${roleRoom}`);
      }
      if (user.id) {
        await client.join(`user:${user.id}`);
      }
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Socket disconnected: ${client.id}`, 'RealtimeGateway');
  }

  emitToTenant(tenantId: string, event: string, payload: unknown) {
    this.server?.to(`tenant:${tenantId}`).emit(event, payload);
  }

  emitToThread(threadId: string, event: string, payload: unknown) {
    this.server?.to(`thread:${threadId}`).emit(event, payload);
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  @SubscribeMessage('thread:join')
  async handleJoinThread(@ConnectedSocket() client: Socket, @MessageBody() body: { threadId: string }) {
    const user = client.data.user;
    if (!user || !body?.threadId) return { ok: false };

    const isClient = user.role === 'CLIENT' || user.user_type === 'client';
    const thread = await this.prisma.messageThread.findFirst({
      where: {
        id: body.threadId,
        tenantId: user.tenant_id,
        ...(isClient ? { clientId: user.id } : {}),
      },
    });
    if (!thread) return { ok: false, error: 'Thread not found' };

    await client.join(`thread:${thread.id}`);
    return { ok: true, threadId: thread.id };
  }

  @SubscribeMessage('thread:leave')
  async handleLeaveThread(@ConnectedSocket() client: Socket, @MessageBody() body: { threadId: string }) {
    if (body?.threadId) {
      await client.leave(`thread:${body.threadId}`);
    }
    return { ok: true };
  }

  @SubscribeMessage('message:typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { threadId: string; isTyping: boolean },
  ) {
    const user = client.data.user;
    if (!user || !body?.threadId) return;
    client.to(`thread:${body.threadId}`).emit('message.typing', {
      threadId: body.threadId,
      userId: user.id,
      isTyping: Boolean(body.isTyping),
    });
  }

  @SubscribeMessage('thread:read')
  async handleThreadRead(@ConnectedSocket() client: Socket, @MessageBody() body: { threadId: string }) {
    const user = client.data.user;
    if (!user || !body?.threadId) return { ok: false };

    const isClient = user.role === 'CLIENT' || user.user_type === 'client';
    const oppositeSender = isClient ? 'STAFF' : 'CLIENT';
    const readAt = new Date();

    await this.prisma.message.updateMany({
      where: {
        tenantId: user.tenant_id,
        threadId: body.threadId,
        senderType: oppositeSender,
        readAt: null,
      },
      data: { readAt },
    });

    this.emitToThread(body.threadId, 'thread.read', {
      threadId: body.threadId,
      readerId: user.id,
      readAt,
    });
    return { ok: true };
  }

  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { threadId: string; text: string; attachmentUrl?: string },
  ) {
    const user = client.data.user;
    if (!user || !body?.threadId || !body?.text) return { ok: false };

    const isClient = user.role === 'CLIENT' || user.user_type === 'client';
    const tenantId = user.tenant_id;
    const thread = await this.prisma.messageThread.findFirst({
      where: { id: body.threadId, tenantId, ...(isClient ? { clientId: user.id } : {}) },
    });
    if (!thread) return { ok: false, error: 'Thread not found' };

    const senderType = isClient ? 'CLIENT' : 'STAFF';
    const message = await this.prisma.message.create({
      data: {
        tenantId,
        threadId: thread.id,
        senderId: user.id,
        senderType,
        text: body.text,
        attachmentUrl: body.attachmentUrl ?? null,
      },
    });

    this.emitToThread(thread.id, 'message.created', message);
    this.emitToTenant(tenantId, 'message.created', message);

    if (isClient) {
      await this.pushService.sendToStaff(tenantId, 'New Client Message', body.text.slice(0, 120), {
        threadId: thread.id,
      });
    } else if (thread.clientId) {
      await this.pushService.sendToUser(tenantId, thread.clientId, 'New Message from Legal Team', body.text.slice(0, 120), {
        threadId: thread.id,
      });
    }

    return { ok: true, data: message };
  }
}
