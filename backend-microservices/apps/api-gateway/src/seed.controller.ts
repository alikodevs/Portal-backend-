import { Controller, ForbiddenException, Post, Req } from '@nestjs/common';

@Controller('api/seed')
export class SeedController {
  @Post()
  async run(@Req() req: any) {
    const enabled =
      process.env.NODE_ENV === 'production'
        ? process.env.MAINTENANCE_MODE === 'true' && process.env.ALLOW_PRODUCTION_SEED === 'true'
        : process.env.ENABLE_DEMO_SEED === 'true';
    if (!enabled || req.user?.role !== 'SUPER_ADMIN') throw new ForbiddenException('Demo seeding unavailable');
    const { seed }: typeof import('../../../scripts/seed') = require('../../../scripts/seed');
    await seed();
    return { success: true, message: 'Demo workspace seeded' };
  }
}
