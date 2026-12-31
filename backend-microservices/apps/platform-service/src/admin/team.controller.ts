import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client/platform';
import { listOrder, wantsPage } from './list-order';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { type Actor, email, like, paging, siteUrl, text } from './common';

const role = z.enum(['ADMIN', 'CONTENT', 'FINANCE', 'SALES', 'SUPPORT', 'OWNER']);
export const hashInvite = (token: string) => createHash('sha256').update(token).digest('hex');
function invite() {
  const token = randomBytes(32).toString('hex');
  return {
    data: { inviteHash: hashInvite(token), inviteExpires: new Date(Date.now() + 7 * 86400000) },
    inviteUrl: siteUrl() + '/platform/accept-invite?token=' + token,
  };
}
@Controller('api/platform/admin/team')
@RequirePermission('manage_team')
export class TeamController {
  constructor(
    private readonly db: PrismaService,
    private readonly mail: MailService,
  ) {}

  private async deliverInvitation(recipient: string, inviteUrl: string) {
    const url = inviteUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const delivery = await this.mail.sendEmail(
      recipient,
      'Invitation to the SerawitLaw platform',
      '<p>You have been invited to join the SerawitLaw platform team.</p>' +
        '<p><a href="' + url + '">Accept invitation</a></p>' +
        '<p>This private link works once and expires in 7 days. If you did not expect it, ignore this email.</p>',
    );
    return { inviteUrl, emailed: delivery === 'sent', delivery };
  }

  @Get('directory')
  @RequirePermission('view_directory')
  async directory() {
    const people = await this.db.platformAdminUser.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, fullName: true },
    });
    return people.map((u) => ({ id: u.id, name: u.fullName }));
  }

  @Get()
  async list(@Query() query: Record<string, string>) {
    const { q, status, page, pageSize, range } = paging(query);
    const paged = wantsPage(query);
    const where: Prisma.PlatformAdminUserWhereInput = {
      status: status === 'REVOKED' ? 'INVITED' : status || undefined,
      ...(status === 'REVOKED' ? { inviteHash: null } : status === 'INVITED' ? { inviteHash: { not: null } } : {}),
      OR: q ? [{ fullName: like(q) }, { email: like(q) }] : undefined,
    };
    const rows = this.db.platformAdminUser.findMany({
      where, ...(paged ? range : {}),
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        totpEnabled: true,
        lastLoginAt: true,
        createdAt: true,
        inviteExpires: true,
      },
      orderBy: listOrder<Prisma.PlatformAdminUserOrderByWithRelationInput>(query, {
        createdAt: d => ({ createdAt: d }),
        fullName: d => ({ fullName: d }),
        role: d => ({ role: d }),
        lastLoginAt: d => ({ lastLoginAt: { sort: d, nulls: 'last' } }),
        inviteExpires: d => ({ inviteExpires: { sort: d, nulls: 'last' } }),
      }, 'createdAt', 'asc'),
    });
    const [users, total] = await this.db.$transaction([rows, this.db.platformAdminUser.count({ where })]);
    const items = users.map((u) => ({ ...u, name: u.fullName, roleLabel: u.role.replace('_', ' ') }));
    return paged ? { items, total, page, pageSize } : items;
  }

  @Post()
  async create(@Body() body: unknown, @Req() req: Actor) {
    const input = z.object({ name: text, email, role }).parse(body);
    if (input.role === 'OWNER' && req.user.role !== 'OWNER') throw new ForbiddenException();
    const link = invite();
    await this.db.platformAdminUser.create({
      data: {
        email: input.email,
        fullName: input.name,
        passwordHash: '',
        role: input.role,
        status: 'INVITED',
        ...link.data,
      },
    });
    return this.deliverInvitation(input.email, link.inviteUrl);
  }

  private async target(id: string, req: Actor) {
    const target = await this.db.platformAdminUser.findUniqueOrThrow({ where: { id } });
    if (
      id === req.user.id ||
      target.role === 'PLATFORM_ADMIN' ||
      (target.role === 'OWNER' && req.user.role !== 'OWNER')
    ) {
      throw new ForbiddenException('This account cannot be changed here.');
    }
    return target;
  }

  @Post(':id/reinvite')
  async resend(@Param('id') id: string, @Req() req: Actor) {
    const target = await this.target(id, req);
    const link = invite();
    await this.db.platformAdminUser.update({ where: { id, version: target.version, status: 'INVITED' }, data: { ...link.data, version: { increment: 1 } } });
    return this.deliverInvitation(target.email, link.inviteUrl);
  }

  @Post(':id/revoke-invite')
  async revoke(@Param('id') id: string, @Req() req: Actor) {
    const target = await this.target(id, req);
    await this.db.platformAdminUser.update({
      where: { id, version: target.version, status: 'INVITED' },
      data: { inviteHash: null, inviteExpires: null, version: { increment: 1 } },
    });
    return { ok: true };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() req: Actor) {
    const input = z
      .object({ role, status: z.enum(['ACTIVE', 'DISABLED']) })
      .partial()
      .parse(body);
    const target = await this.target(id, req);
    if (input.role === 'OWNER' && req.user.role !== 'OWNER') throw new ForbiddenException();
    if (input.status === 'ACTIVE' && !target.passwordHash)
      throw new BadRequestException('Accept the invitation first.');
    await this.db.$transaction(async (tx) => {
      await tx.platformAdminUser.update({
        where: { id, version: target.version },
        data: {
          ...input,
          version: { increment: 1 },
          ...(input.status === 'DISABLED' ? { inviteHash: null, inviteExpires: null } : {}),
        },
      });
      if (input.role === 'SALES' && target.status === 'ACTIVE')
        await tx.affiliatePartner.upsert({
          where: { adminUserId: id },
          update: {},
          create: { adminUserId: id, referralCode: randomBytes(8).toString('hex').toUpperCase() },
        });
      if ((input.role && input.role !== 'SALES') || input.status === 'DISABLED') {
        await tx.affiliatePartner.updateMany({ where: { adminUserId: id }, data: { status: 'SUSPENDED' } });
      }
    });
    return { ok: true };
  }

  @Post(':id/reset-2fa')
  async reset(@Param('id') id: string, @Req() req: Actor) {
    const target = await this.target(id, req);
    await this.db.platformAdminUser.update({
      where: { id, version: target.version },
      data: { totpSecret: null, totpEnabled: false, version: { increment: 1 } },
    });
    return { ok: true };
  }
}
