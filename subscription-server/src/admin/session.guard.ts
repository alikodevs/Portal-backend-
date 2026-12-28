import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly db: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    if (!req.user) return true; // Public routes only, after JwtAuthGuard.
    if (!req.user.id || req.user.user_type !== 'platform_admin') throw new UnauthorizedException();
    const user = await this.db.platformAdminUser.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        version: true,
        totpEnabled: true,
      },
    });
    if (
      !user ||
      user.status !== 'ACTIVE' ||
      (req.user.version ?? 0) !== user.version ||
      user.role !== req.user.role
    ) {
      throw new UnauthorizedException('Please sign in again.');
    }
    req.user = { ...user, name: user.fullName };
    return true;
  }
}
