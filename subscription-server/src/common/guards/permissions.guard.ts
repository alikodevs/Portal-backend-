import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/auth.decorators';

const admin = [
  'manage_platform_firms',
  'manage_affiliates',
  'approve_commissions',
  'view_platform_plans',
  'manage_team',
  'manage_content',
  'manage_support',
  'manage_billing',
  'view_audit',
  'view_directory',
];
const ROLE_PERMISSIONS: Record<string, string[]> = {
  PLATFORM_ADMIN: [...admin, 'manage_settings'],
  OWNER: [...admin, 'manage_settings'],
  ADMIN: admin.filter((p) => p !== 'manage_team'),
  SUPPORT: ['manage_support', 'view_directory'],
  FINANCE: ['manage_billing', 'view_platform_plans'],
  CONTENT: ['manage_content'],
  SALES: ['view_own_affiliates', 'manage_own_referrals', 'view_own_commissions', 'view_platform_plans'],
};

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const role = String(req.user?.role || '').toUpperCase();
    const granted = ROLE_PERMISSIONS[role] || [];

    for (const perm of required) {
      if (!granted.includes(perm)) {
        throw new ForbiddenException(`Permission '${perm}' required`);
      }
    }
    return true;
  }
}
