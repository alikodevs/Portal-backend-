import { z, ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const notFound = (what = 'Record') => new HttpError(404, `${what} not found.`);
export const badRequest = (msg, details) => new HttpError(400, msg, details);

export const handler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) throw badRequest('Some fields need attention.', r.error.flatten().fieldErrors);
  return r.data;
}

export function platformErrorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Some fields need attention.', details: err.flatten().fieldErrors });
  }
  if (err?.name === 'SequelizeUniqueConstraintError' || err?.parent?.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'That already exists.', details: err.parent?.sqlMessage });
  }
  if (err?.type?.startsWith?.('Stripe')) {
    return res.status(502).json({ error: `Stripe: ${err.message}` });
  }
  console.error('[PlatformAPI]', err);
  return res.status(500).json({ error: 'Something went wrong on our side. Try again.' });
}

export const listQuery = z.object({
  q: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

export const offset = (page, pageSize) => (page - 1) * pageSize;
export const like = (q) => `%${String(q).replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60);
