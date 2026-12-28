import { z } from 'zod';
import sequelize from '../config/database.js';
import PlatformContentEntry from '../models/PlatformContentEntry.js';
import PlatformContentRelease from '../models/PlatformContentRelease.js';
import { audit } from '../services/platformAuditService.js';
import {
  CONTENT_DEFAULTS,
  CONTENT_KEYS,
  CONTENT_LABELS,
  ICONS,
  validateContent,
} from '../services/platformContentService.js';
import { badRequest, handler, notFound, parse } from '../utils/platformHttp.js';
import { invalidateSiteCache } from './platformPublicController.js';

const keyParam = z.enum(CONTENT_KEYS);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const listContent = handler(async (_req, res) => {
  const rows = await PlatformContentEntry.findAll();
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const lastRelease = await PlatformContentRelease.findOne({ order: [['createdAt', 'DESC']] });
  res.json({
    entries: CONTENT_KEYS.map((key) => {
      const r = by[key];
      return {
        key,
        label: CONTENT_LABELS[key],
        draft: r?.draft ?? CONTENT_DEFAULTS[key],
        published: r?.published ?? null,
        changed: !r?.published || !same(r.draft, r.published),
        updatedAt: r?.updatedAt ?? null,
        publishedAt: r?.publishedAt ?? null,
      };
    }),
    icons: ICONS,
    lastRelease: lastRelease
      ? {
          id: lastRelease.id,
          createdAt: lastRelease.createdAt,
          publishedBy: lastRelease.publishedBy,
          note: lastRelease.note,
        }
      : null,
  });
});

export const saveContentDraft = handler(async (req, res) => {
  const key = parse(keyParam, req.params.key);
  const r = validateContent(key, req.body?.value);
  if (!r.success) {
    throw badRequest(
      'Some fields need attention.',
      r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    );
  }
  await PlatformContentEntry.upsert({ key, draft: r.data, updatedById: req.admin.id });
  await audit(req, 'content.saved', 'content', key, `Saved a draft of ${CONTENT_LABELS[key]}`);
  res.json({ ok: true, value: r.data });
});

export const discardDraft = handler(async (req, res) => {
  const key = parse(keyParam, req.params.key);
  const row = await PlatformContentEntry.findByPk(key);
  const value = row?.published ?? CONTENT_DEFAULTS[key];
  await PlatformContentEntry.upsert({ key, draft: value });
  await audit(req, 'content.discarded', 'content', key, `Discarded draft changes to ${CONTENT_LABELS[key]}`);
  res.json({ ok: true, value });
});

export const publishContent = handler(async (req, res) => {
  const { note } = parse(z.object({ note: z.string().trim().max(300).optional() }), req.body ?? {});
  const rows = await PlatformContentEntry.findAll();
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  const snapshot = {};
  for (const key of CONTENT_KEYS) {
    const draft = by[key]?.draft ?? CONTENT_DEFAULTS[key];
    const v = validateContent(key, draft);
    if (!v.success) throw badRequest(`${CONTENT_LABELS[key]} has errors. Fix them before publishing.`);
    snapshot[key] = v.data;
  }
  const now = new Date();
  await sequelize.transaction(async (transaction) => {
    for (const key of CONTENT_KEYS) {
      await PlatformContentEntry.upsert(
        { key, draft: snapshot[key], published: snapshot[key], publishedAt: now },
        { transaction }
      );
    }
    await PlatformContentRelease.create(
      { snapshot, note: note || null, publishedBy: req.admin.name },
      { transaction }
    );
  });
  invalidateSiteCache();
  await audit(req, 'content.published', 'content', null, `Published website changes${note ? `: ${note}` : ''}`);
  res.json({ ok: true, publishedAt: now });
});

export const listReleases = handler(async (_req, res) => {
  const rows = await PlatformContentRelease.findAll({
    order: [['createdAt', 'DESC']],
    limit: 30,
    attributes: { exclude: ['snapshot'] },
  });
  res.json(rows);
});

export const restoreRelease = handler(async (req, res) => {
  const rel = await PlatformContentRelease.findByPk(req.params.id);
  if (!rel) throw notFound('Release');
  const snap = rel.snapshot || {};
  for (const key of CONTENT_KEYS) {
    if (!snap[key]) continue;
    await PlatformContentEntry.upsert({ key, draft: snap[key] });
  }
  await audit(
    req,
    'content.restored',
    'content',
    null,
    `Restored drafts from the release of ${new Date(rel.createdAt).toISOString().slice(0, 10)}`
  );
  res.json({ ok: true });
});
