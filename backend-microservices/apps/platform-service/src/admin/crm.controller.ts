import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Prisma } from '@prisma/client/platform';
import { z } from 'zod';
import { Public, RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import {
  type Actor,
  date,
  email,
  firmSelect,
  like,
  optionalText,
  paging,
  person,
  personSelect,
  settings,
  text,
} from './common';
import { listOrder } from './list-order';
import { newFirm } from './firms.controller';

const lead = z.object({
  fullName: text,
  email,
  firmName: text.nullish(),
  phone: optionalText,
  firmSize: optionalText,
  kind: z.enum(['DEMO', 'PILOT', 'WAITLIST', 'SECURITY_OVERVIEW', 'CONTACT']).default('CONTACT'),
  message: optionalText,
  sourcePath: optionalText,
  plan: optionalText,
  preferredSlot: optionalText,
  practiceAreas: z.array(text).max(80).default([]),
});
const leadEdit = lead.partial().extend({
  stage: z.enum(['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'PILOT', 'WON', 'LOST']).optional(),
  ownerId: z.string().uuid().nullish(),
  nextStepAt: date,
  lostReason: optionalText,
});
const leadLinks = { owner: { select: personSelect }, firm: { select: firmSelect } };
const ticketStatus = z.enum(['OPEN', 'PENDING', 'RESOLVED', 'CLOSED']);
const ticket = z.object({
  firmId: z.string().uuid().nullish(),
  requesterName: text,
  requesterEmail: email,
  subject: text,
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
  category: z.enum(['BILLING', 'TECHNICAL', 'ONBOARDING', 'ACCOUNT', 'OTHER']).default('OTHER'),
});
const ticketLinks = { assignee: { select: personSelect }, firm: { select: firmSelect } };
const message = z.string().trim().min(1).max(15000);
const noteView = (n: { authorName: string | null }) => ({
  ...n,
  author: n.authorName ? { name: n.authorName } : null,
  fromCustomer: false,
});
type Lead = Prisma.PlatformLeadGetPayload<{ include: typeof leadLinks }>;
type Ticket = Prisma.PlatformTicketGetPayload<{ include: typeof ticketLinks }>;
const leadView = (l: Lead) => ({
  ...l,
  stage: l.status,
  firmName: l.firmName || l.fullName,
  owner: person(l.owner),
});
const ticketView = (t: Ticket) => ({ ...t, requesterEmail: t.email, assignee: person(t.assignee) });
const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

@Controller('api/platform')
export class CrmController {
  constructor(
    private readonly db: PrismaService,
    private readonly mail: MailService,
  ) {}

  @Public()
  @Post('public/leads')
  async submit(@Body() body: Record<string, unknown>) {
    const input = lead.parse({
      ...body,
      fullName: body.full_name || body.fullName || body.email,
      firmName: body.firm_name || body.firmName || null,
      firmSize: body.firm_size,
      practiceAreas: body.practice_areas,
      preferredSlot: body.preferred_slot,
      sourcePath: body.source_path,
      kind: String(body.kind || 'CONTACT').toUpperCase(),
    });
    const code = z.string().max(32).optional().parse(body.referral_code)?.toUpperCase();
    const row = await this.db.$transaction(async (tx) => {
      const created = await tx.platformLead.create({ data: input });
      if (code) {
        const partner = await tx.affiliatePartner.findFirst({
          where: { referralCode: code, status: 'ACTIVE' },
        });
        if (partner)
          await tx.referralAttribution.create({
            data: { affiliateId: partner.id, referralCode: code, leadId: created.id },
          });
      }
      return created;
    });
    const config = await settings(this.db);
    const notices = config.leadNotifyEmails.map((to) =>
      this.mail.sendEmail(to, 'New platform lead', escapeHtml(row.fullName)),
    );
    if (config.sendLeadAutoReply)
      notices.push(
        this.mail.sendEmail(
          row.email,
          'Request received',
          'We received your request and will reply within one business day.',
        ),
      );
    await Promise.all(notices);
    return { success: true, data: { id: row.id } };
  }

  @Get('admin/leads')
  @RequirePermission('manage_platform_firms')
  async leads(@Query() query: Record<string, string>) {
    const { page, pageSize, q, range } = paging(query);
    const where: Prisma.PlatformLeadWhereInput = {
      kind: query.kind || undefined,
      status: query.stage || undefined,
      OR: q ? [{ fullName: like(q) }, { email: like(q) }, { firmName: like(q) }] : undefined,
    };
    const [total, list] = await this.db.$transaction([
      this.db.platformLead.count({ where }),
      this.db.platformLead.findMany({
        where,
        include: leadLinks,
        orderBy: listOrder<Prisma.PlatformLeadOrderByWithRelationInput>(query, {
          createdAt: d => ({ createdAt: d }),
          fullName: d => ({ fullName: d }),
          firmName: d => ({ firmName: { sort: d, nulls: 'last' } }),
          nextStepAt: d => ({ nextStepAt: { sort: d, nulls: 'last' } }),
          stage: d => ({ status: d }),
        }, 'createdAt'),
        ...range,
      }),
    ]);
    const items = list.map(leadView);
    return { items, total, page, pageSize, success: true, count: total, data: items };
  }

  @Post('admin/leads')
  @RequirePermission('manage_platform_firms')
  async add(@Body() body: unknown) {
    return leadView(await this.db.platformLead.create({ data: lead.parse(body), include: leadLinks }));
  }

  @Get('admin/leads/:id')
  @RequirePermission('manage_platform_firms')
  async detail(@Param('id') id: string) {
    const row = await this.db.platformLead.findUniqueOrThrow({
      where: { id },
      include: { ...leadLinks, _count: { select: { referralAttributions: true } }, notes: { orderBy: { createdAt: 'desc' } } },
    });
    const related = await this.db.platformLead.findMany({
      where: { email: row.email, id: { not: id } },
      select: { id: true, kind: true, createdAt: true, status: true },
    });
    return {
      ...leadView(row),
      canDelete: !row.firmId && !row.notes.length && !row._count.referralAttributions,
      notes: row.notes.map(noteView),
      related: related.map((r) => ({ ...r, stage: r.status })),
    };
  }

  @Patch('admin/leads/:id')
  @RequirePermission('manage_platform_firms')
  async edit(@Param('id') id: string, @Body() body: unknown) {
    const { stage, ...input } = leadEdit.parse(body);
    const row = await this.db.platformLead.findUniqueOrThrow({ where: { id } });
    if ((stage ?? row.status) === 'LOST' && !(input.lostReason === undefined ? row.lostReason : input.lostReason)?.trim())
      throw new BadRequestException('Enter a reason for losing this lead.');
    if (stage && stage !== 'LOST') input.lostReason = null;
    if (stage === 'WON' && !row.firmId) throw new BadRequestException('Convert the lead to a firm first.');
    if (stage && stage !== 'WON' && row.firmId)
      throw new ConflictException('This lead has already been converted.');
    return leadView(
      await this.db.platformLead.update({
        where: { id, firmId: row.firmId },
        data: { ...input, status: stage },
        include: leadLinks,
      }),
    );
  }

  @Post('admin/leads/:id/notes')
  @RequirePermission('manage_platform_firms')
  addNote(@Param('id') leadId: string, @Body('body') body: string, @Req() req: Actor) {
    return this.db.platformNote.create({
      data: { leadId, body: message.parse(body), authorName: req.user.name },
    });
  }

  @Post('admin/leads/:id/convert')
  @RequirePermission('manage_platform_firms')
  async convert(@Param('id') id: string) {
    return this.db.$transaction(
      async (tx) => {
        const row = await tx.platformLead.findUniqueOrThrow({
          where: { id },
          include: { firm: { select: firmSelect } },
        });
        if (row.firm) return row.firm;
        const firm = await newFirm(tx, {
          name: row.firmName || row.fullName,
          ownerName: row.fullName,
          ownerEmail: row.email,
          phone: row.phone,
          size: row.firmSize,
          practiceAreas: row.practiceAreas,
          status: 'TRIAL',
        });
        await tx.platformLead.update({
          where: { id, firmId: null },
          data: { status: 'WON', firmId: firm.id, lostReason: null, nextStepAt: null },
        });
        await tx.referralAttribution.updateMany({
          where: { leadId: id, firmId: null },
          data: { firmId: firm.id, status: 'SIGNED_UP' },
        });
        return { id: firm.id, name: firm.name };
      },
      { isolationLevel: 'Serializable' },
    );
  }

  @Delete('admin/leads/:id')
  @RequirePermission('manage_platform_firms')
  async remove(@Param('id') id: string) {
    const result = await this.db.platformLead.deleteMany({ where: { id, firmId: null, notes: { none: {} }, referralAttributions: { none: {} } } });
    if (!result.count) throw new ConflictException('Keep leads linked to a firm, notes or a referral.');
    return { ok: true };
  }

  @Public()
  @Post('public/support')
  async publicSupport(@Body() body: Record<string, unknown>) {
    const row = await this.db.platformTicket.create({
      data: {
        email: email.parse(body.email),
        subject: text.parse(body.subject),
        message: message.parse(body.message),
        requesterName: text.parse(body.name || body.email),
      },
    });
    const config = await settings(this.db);
    if (config.supportEmail)
      await this.mail.sendEmail(config.supportEmail, 'New support request', escapeHtml(row.subject));
    return { success: true, data: { id: row.id, number: row.number } };
  }

  @Get('admin/support')
  @RequirePermission('manage_support')
  async tickets(@Query() query: Record<string, string>) {
    const { page, pageSize, q, status, range } = paging(query);
    const where: Prisma.PlatformTicketWhereInput = {
      status: status ? { in: status.split(',') } : undefined,
      priority: query.priority ? { in: query.priority.split(',') } : undefined,
      OR: q ? [{ subject: like(q) }, { email: like(q) }, { requesterName: like(q) }] : undefined,
    };
    const [total, rows] = await this.db.$transaction([
      this.db.platformTicket.count({ where }),
      this.db.platformTicket.findMany({
        where,
        ...range,
        include: ticketLinks,
        orderBy: listOrder<Prisma.PlatformTicketOrderByWithRelationInput>(query, {
          updatedAt: d => ({ updatedAt: d }),
          createdAt: d => ({ createdAt: d }),
          number: d => ({ number: d }),
          subject: d => ({ subject: d }),
          status: d => ({ status: d }),
        }, 'updatedAt'),
      }),
    ]);
    return { items: rows.map(ticketView), total, page, pageSize };
  }

  @Post('admin/support')
  @RequirePermission('manage_support')
  async open(@Body() body: unknown) {
    const { requesterEmail, body: initial, ...data } = ticket.extend({ body: message }).parse(body);
    return ticketView(
      await this.db.platformTicket.create({
        data: { ...data, email: requesterEmail, message: initial },
        include: ticketLinks,
      }),
    );
  }

  @Get('admin/support/:id')
  @RequirePermission('manage_support')
  async ticket(@Param('id') id: string) {
    const row = await this.db.platformTicket.findUniqueOrThrow({
      where: { id },
      include: { ...ticketLinks, messages: { orderBy: { createdAt: 'asc' } } },
    });
    return {
      ...ticketView(row),
      messages: [
        {
          id,
          body: row.message,
          fromCustomer: true,
          internal: false,
          createdAt: row.createdAt,
          author: null,
        },
        ...row.messages.map(noteView),
      ],
    };
  }

  @Patch('admin/support/:id')
  @RequirePermission('manage_support')
  editTicket(@Param('id') id: string, @Body() body: unknown) {
    const data = ticket
      .pick({ priority: true, category: true, subject: true })
      .partial()
      .extend({ status: ticketStatus.optional(), assigneeId: z.string().uuid().nullish() })
      .parse(body);
    return this.db.platformTicket.update({ where: { id }, data });
  }

  @Post('admin/support/:id/messages')
  @RequirePermission('manage_support')
  async reply(@Param('id') id: string, @Body() body: unknown, @Req() req: Actor) {
    const input = z
      .object({ body: message, status: ticketStatus.optional(), internal: z.boolean() })
      .parse(body);
    const row = await this.db.platformTicket.update({
      where: { id },
      data: {
        status: input.status,
        updatedAt: new Date(),
        messages: { create: { authorName: req.user.name, body: input.body, internal: input.internal } },
      },
    });
    const delivery = input.internal ? 'internal' : row.email
      ? await this.mail.sendEmail(row.email, row.subject, escapeHtml(input.body))
      : 'disabled';
    return { delivery, emailed: delivery === 'sent' };
  }
}
