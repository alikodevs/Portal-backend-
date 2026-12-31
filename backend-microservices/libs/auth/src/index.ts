import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { CanActivate, ExecutionContext, ForbiddenException, Global, Injectable, Module, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
const STAFF_CHALLENGE = 'allowStaffChallenge';
export const AllowStaffChallenge = () => SetMetadata(STAFF_CHALLENGE, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

export const PERMISSIONS_KEY = 'permissions';
export const RequirePermission = (...perms: string[]) => SetMetadata(PERMISSIONS_KEY, perms);

const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'FIRM_ADMIN', 'ADMIN', 'PLATFORM_ADMIN']);

const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN: ['view_dashboard', 'view_all_matters', 'manage_matters', 'view_all_clients', 'manage_clients', 'view_leads', 'manage_billing', 'manage_team', 'manage_practice_settings', 'view_audit_logs', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages', 'manage_settings', 'manage_affiliates', 'approve_commissions'],
  PLATFORM_ADMIN: ['view_dashboard', 'manage_affiliates', 'approve_commissions', 'manage_platform_firms', 'view_own_affiliates', 'manage_own_referrals', 'view_own_commissions', 'view_platform_plans'],
  SALES: ['view_own_affiliates', 'manage_own_referrals', 'view_own_commissions', 'view_platform_plans'],
  FIRM_ADMIN: ['view_dashboard', 'view_all_matters', 'manage_matters', 'view_all_clients', 'manage_clients', 'view_leads', 'manage_billing', 'manage_team', 'manage_practice_settings', 'view_audit_logs', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages', 'manage_settings'],
  ADMIN: ['view_dashboard', 'view_all_matters', 'manage_matters', 'view_all_clients', 'manage_clients', 'view_leads', 'manage_billing', 'manage_team', 'manage_practice_settings', 'view_audit_logs', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages', 'manage_settings'],
  ATTORNEY: ['view_dashboard', 'manage_matters', 'view_all_clients', 'view_leads', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages'],
  PARALEGAL: ['view_dashboard', 'manage_matters', 'manage_documents', 'manage_tasks', 'send_messages'],
  CASE_MANAGER: ['view_dashboard', 'manage_matters', 'view_all_clients', 'view_leads', 'manage_documents', 'manage_tasks', 'send_messages'],
  INTAKE_SPECIALIST: ['view_dashboard', 'view_leads'],
  BILLING_STAFF: ['view_dashboard', 'manage_billing'],
  STAFF: ['view_dashboard'],
};

export function hasPermission(user: any, permission: string): boolean {
  if (!user) return false;
  const role = String(user.role || '').toUpperCase();
  if (ADMIN_ROLES.has(role)) return true;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(permission);
  }
  return (ROLE_DEFAULT_PERMISSIONS[role] || []).includes(permission);
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const authHeader = req.headers?.authorization as string | undefined;
    if (!authHeader?.startsWith('Bearer ')) return false;

    const token = authHeader.slice(7);
    try {
      req.user = await this.jwtService.verifyAsync(token);
      if (req.user.user_type === 'staff' && req.user.aal !== 'aal2') {
        return !!this.reflector.get<boolean>(STAFF_CHALLENGE, context.getHandler());
      }
      return true;
    } catch {
      throw new UnauthorizedException('Session expired. Sign in again.');
    }
  }
}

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
    const user = req.user;
    if (!user || user.role === 'CLIENT' || user.user_type === 'client') {
      throw new ForbiddenException('Staff permissions required');
    }
    for (const perm of required) {
      if (!hasPermission(user, perm)) {
        throw new ForbiddenException(`Permission '${perm}' required`);
      }
    }
    return true;
  }
}

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const status = String(req.headers?.['x-subscription-status'] || req.subscriptionStatus || '').toUpperCase();
    if (status === 'SUSPENDED' || status === 'CANCELLED') {
      throw new ForbiddenException('Firm subscription is suspended or cancelled');
    }
    return true;
  }
}

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET_FILE
          ? readFileSync(process.env.JWT_SECRET_FILE, 'utf8').trim()
          : process.env.JWT_SECRET;
        if (!secret || secret.length < 32 || secret.startsWith('change-me')) {
          throw new Error('Configure a private JWT_SECRET of at least 32 characters');
        }
        return { secret, signOptions: { expiresIn: process.env.JWT_EXPIRES_IN || '7d' } };
      },
    }),
  ],
  providers: [JwtAuthGuard, PermissionsGuard, SubscriptionGuard],
  exports: [JwtModule, JwtAuthGuard, PermissionsGuard, SubscriptionGuard],
})
export class AuthModule {}
