import { BadRequestException } from '@nestjs/common';

type Direction = 'asc' | 'desc';
type Ordering = { sort?: string; direction?: string };

// Only server-defined fields can become Prisma order clauses. IDs break ties across pages.
export function listOrder<T>(
  query: Ordering,
  fields: Record<string, (direction: Direction) => T>,
  fallback: string,
  defaultDirection: Direction = 'desc',
) {
  const sort = query.sort ?? fallback;
  const direction = query.direction ?? defaultDirection;
  if (typeof sort !== 'string' || !Object.prototype.hasOwnProperty.call(fields, sort))
    throw new BadRequestException('Unsupported sort field.');
  if (direction !== 'asc' && direction !== 'desc')
    throw new BadRequestException('Direction must be asc or desc.');
  return [fields[sort](direction), { id: direction } as const];
}

export function wantsPage(query: Record<string, string>) {
  return query.page !== undefined || query.pageSize !== undefined;
}
