import { Controller, Get, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client/platform';
import { listOrder } from '../admin/list-order';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

class DirectoryQuery {
  @IsOptional() @IsString() @MaxLength(255) q?: string;
  @IsOptional() @IsIn(['', 'OWNER', 'ATTORNEY', 'STAFF', 'BILLING']) role?: string;
  @IsOptional() @IsIn(['', 'ACTIVE', 'INVITED', 'DISABLED']) status?: string;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsString() direction?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 30;
}

@Controller('api/platform/admin/users')
@RequirePermission('view_directory')
export class DirectoryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query() { q, role, status, page, pageSize, sort, direction }: DirectoryQuery) {
    const search = q?.trim();
    const where: Prisma.PlatformFirmUserWhereInput = {
      role: role || undefined,
      status: status || undefined,
      OR: search ? [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ] : undefined,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.platformFirmUser.findMany({
        where,
        select: {
          id: true, firmId: true, name: true, email: true, role: true, status: true,
          barNumber: true, createdAt: true, lastActiveAt: true,
          firm: { select: { id: true, name: true, status: true } },
        },
        orderBy: listOrder<Prisma.PlatformFirmUserOrderByWithRelationInput>({ sort, direction }, {
          createdAt: d => ({ createdAt: d }),
          name: d => ({ name: d }),
          firm: d => ({ firm: { name: d } }),
          role: d => ({ role: d }),
          lastActiveAt: d => ({ lastActiveAt: { sort: d, nulls: 'last' } }),
        }, 'createdAt'),
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.platformFirmUser.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }
}
