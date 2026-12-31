import { BadRequestException, Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { Prisma } from '@prisma/client/platform';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { Public, RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { type Actor, planView } from './common';
import { CONTENT_DEFAULTS, CONTENT_KEYS, CONTENT_LABELS, CONTENT_SCHEMAS, ICONS } from './content.schema';

const releaseSelect = { id: true, createdAt: true, publishedBy: true, note: true };
function section(value: string) {
  const key = CONTENT_KEYS.find((k) => k === value);
  if (!key) throw new BadRequestException('Unknown website section.');
  return key;
}

@Controller('api/platform')
export class ContentController {
  constructor(private readonly db: PrismaService) {}

  @Public()
  @Get('public/site')
  async site() {
    const [entries, plans] = await Promise.all([
      this.db.platformContentEntry.findMany({
        where: { published: true, key: { in: CONTENT_KEYS } },
        select: { key: true, body: true },
      }),
      this.db.platformPlan.findMany({
        where: { OR: [{ active: true }, { comingSoon: true }] },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);
    const site = Object.fromEntries(entries.map((e) => [e.key, e.body]));
    if (Array.isArray(site.practiceAreas))
      site.practiceAreas = site.practiceAreas.filter(
        (p) => p && typeof p === 'object' && !Array.isArray(p) && p.enabled !== false,
      );
    return {
      ...site,
      success: true,
      plans: plans
        .map(planView)
        .map((p) => ({
          code: p.code,
          name: p.name,
          who: p.tagline,
          monthly: p.monthlyPrice,
          yearly: p.yearlyPrice,
          features: p.features,
          highlight: p.highlight,
          soon: p.comingSoon,
        })),
    };
  }

  @Get('admin/content')
  @RequirePermission('manage_content')
  async list() {
    const rows = await this.db.platformContentEntry.findMany();
    const entries = CONTENT_KEYS.map((key) => {
      const row = rows.find((r) => r.key === key);
      const draft = row?.draft ?? row?.body ?? CONTENT_DEFAULTS[key];
      const published = row?.published ? row.body : null;
      return {
        key,
        label: CONTENT_LABELS[key],
        draft,
        published,
        changed: !isDeepStrictEqual(draft, published),
        updatedAt: row?.updatedAt ?? null,
        publishedAt: row?.publishedAt ?? null,
      };
    });
    const lastRelease = await this.db.platformRelease.findFirst({
      orderBy: { createdAt: 'desc' },
      select: releaseSelect,
    });
    return { entries, icons: ICONS, lastRelease };
  }

  @Put('admin/content/:key')
  @RequirePermission('manage_content')
  save(@Param('key') name: string, @Body('value') value: unknown) {
    const key = section(name);
    const draft = CONTENT_SCHEMAS[key].parse(value);
    return this.db.platformContentEntry.upsert({
      where: { key },
      create: { key, body: CONTENT_DEFAULTS[key], draft },
      update: { draft },
    });
  }

  @Post('admin/content/:key/discard')
  @RequirePermission('manage_content')
  discard(@Param('key') name: string) {
    return this.db.platformContentEntry.updateMany({
      where: { key: section(name) },
      data: { draft: Prisma.DbNull },
    });
  }

  @Post('admin/content/publish')
  @RequirePermission('manage_content')
  publish(@Req() req: Actor, @Body('note') note?: string) {
    return this.db.$transaction(
      async (tx) => {
        const rows = await tx.platformContentEntry.findMany();
        const snapshot: Record<string, Prisma.InputJsonValue> = {};
        for (const key of CONTENT_KEYS) {
          const row = rows.find((r) => r.key === key);
          const body = CONTENT_SCHEMAS[key].parse(row?.draft ?? row?.body ?? CONTENT_DEFAULTS[key]);
          snapshot[key] = body;
          const data = { body, published: true, publishedAt: new Date(), draft: Prisma.DbNull };
          await tx.platformContentEntry.upsert({ where: { key }, create: { key, ...data }, update: data });
        }
        return tx.platformRelease.create({
          data: { snapshot, publishedBy: req.user.email, note: z.string().max(500).optional().parse(note) },
          select: releaseSelect,
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  @Get('admin/content/releases')
  @RequirePermission('manage_content')
  history() {
    return this.db.platformRelease.findMany({ select: releaseSelect, orderBy: { createdAt: 'desc' } });
  }

  @Post('admin/content/releases/:id/restore')
  @RequirePermission('manage_content')
  async restore(@Param('id') id: string) {
    const release = await this.db.platformRelease.findUniqueOrThrow({ where: { id } });
    const snapshot = release.snapshot as Prisma.JsonObject;
    await this.db.$transaction(
      CONTENT_KEYS.map((key) =>
        this.db.platformContentEntry.update({
          where: { key },
          data: { draft: CONTENT_SCHEMAS[key].parse(snapshot[key]) },
        }),
      ),
    );
    return { ok: true };
  }
}
