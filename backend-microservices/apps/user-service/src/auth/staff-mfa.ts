import { ConflictException, ForbiddenException, HttpException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TenantSecrets, portalFields } from '@workspace/common';
import { randomUUID } from 'node:crypto';
import { authenticator } from 'otplib';
import type { Profile } from '@prisma/client/user';
import type { PrismaService } from '../prisma/prisma.service';

type Session = { id: string; tenant_id: string; user_type: string; aal?: string; jti?: string };
type Factor = { secret_ref: string; pending_login: string | null };

export class StaffMfa {
  constructor(private readonly db: PrismaService, private readonly jwt: JwtService) {}

  private get secrets() {
    return new TenantSecrets(process.env.STAFF_MFA_KEY_FILE || '.secrets/staff-mfa.key');
  }

  private async checkEmployee(profile: Profile) {
    if (!profile.tenantId) throw new ForbiddenException('Missing firm membership');
    if (profile.employeeId && !await this.db.employee.findFirst({
      where: { id: profile.employeeId, tenantId: profile.tenantId, status: 'ACTIVE' },
      select: { id: true },
    })) throw new ForbiddenException('Staff membership is inactive');
  }

  async issue(profile: Profile, aal: 'aal1' | 'aal2' = 'aal1') {
    await this.checkEmployee(profile);
    const token = await this.jwt.signAsync({
      id: profile.id, tenant_id: profile.tenantId, user_type: 'staff', aal, jti: randomUUID(),
      ...(aal === 'aal2' ? { role: profile.role, permissions: profile.permissions, email: profile.email } : {}),
    }, { expiresIn: aal === 'aal2' ? '8h' : '10m' });
    return { success: true, token, user: { ...portalFields(profile), user_type: 'staff', aal } };
  }

  async member(session: Session) {
    if (session.user_type !== 'staff' || !session.id || !session.tenant_id) throw new ForbiddenException();
    const profile = await this.db.profile.findFirst({ where: { id: session.id, tenantId: session.tenant_id } });
    if (!profile) throw new UnauthorizedException('Account no longer available');
    await this.checkEmployee(profile);
    return profile;
  }

  async current(session: Session) {
    const profile = await this.member(session);
    const [factor] = await this.db.$queryRaw<{ enrolled: boolean }[]>`
      SELECT pending_login IS NULL AS enrolled FROM staff_mfa
      WHERE tenant_id=${session.tenant_id}::uuid AND user_id=${session.id}::uuid`;
    const enrolled = !!factor?.enrolled;
    const verified = enrolled && session.aal === 'aal2' && !!session.jti;
    return { success: true, user: {
      ...portalFields(profile), user_type: 'staff', aal: verified ? 'aal2' : 'aal1',
      mfa_enrolled: enrolled, mfa_challenge: session.aal === 'aal1' && !!session.jti,
    } };
  }

  private async challenge(session: Session) {
    if (session.aal !== 'aal1' || !session.jti) throw new UnauthorizedException('Sign in again to verify your account.');
    return this.member(session);
  }

  async enroll(session: Session) {
    await this.challenge(session);
    const key = authenticator.generateSecret(20);
    const encrypted = this.secrets.seal(session.tenant_id, 'staff/' + session.id, key);
    // A pending setup belongs to one password login. Never replace a confirmed factor.
    const saved = await this.db.$executeRaw`
      INSERT INTO staff_mfa(tenant_id, user_id, secret_ref, pending_login)
      VALUES (${session.tenant_id}::uuid, ${session.id}::uuid, ${encrypted}, ${session.jti}::uuid)
      ON CONFLICT (tenant_id, user_id) DO UPDATE
      SET secret_ref=excluded.secret_ref, pending_login=excluded.pending_login
      WHERE staff_mfa.pending_login IS NOT NULL`;
    if (!saved) throw new ConflictException('Already enrolled. Sign in again and use your authenticator.');
    return { success: true, key };
  }

  async verify(session: Session, code: string) {
    const profile = await this.challenge(session);
    // Reserve the attempt atomically, even for a wrong code or parallel requests.
    const [factor] = await this.db.$queryRaw<Factor[]>`
      UPDATE staff_mfa SET
        attempts=CASE WHEN window_start <= now()-interval '5 minutes' THEN 1 ELSE attempts+1 END,
        window_start=CASE WHEN window_start <= now()-interval '5 minutes' THEN now() ELSE window_start END
      WHERE tenant_id=${session.tenant_id}::uuid AND user_id=${session.id}::uuid
        AND (attempts < 5 OR window_start <= now()-interval '5 minutes')
        AND (pending_login IS NULL OR pending_login=${session.jti}::uuid)
        AND last_login IS DISTINCT FROM ${session.jti}::uuid
      RETURNING secret_ref, pending_login`;
    if (!factor) throw new HttpException('Check your setup or wait five minutes before trying again.', 429);
    const secret = this.secrets.open(session.tenant_id, 'staff/' + session.id, factor.secret_ref);
    const epoch = Date.now();
    const totp = authenticator.clone({ epoch, window: 0 });
    if (!totp.check(code, secret)) throw new ForbiddenException('Incorrect code. Enter the current code from your authenticator.');
    const step = Math.floor(epoch / 30000);
    const consumed = await this.db.$executeRaw`
      UPDATE staff_mfa SET last_step=${step}, last_login=${session.jti}::uuid, pending_login=NULL, attempts=0, window_start=now()
      WHERE tenant_id=${session.tenant_id}::uuid AND user_id=${session.id}::uuid
        AND secret_ref=${factor.secret_ref} AND last_step < ${step}
        AND last_login IS DISTINCT FROM ${session.jti}::uuid`;
    if (!consumed) throw new ForbiddenException('Use the next code from your authenticator.');
    return this.issue(profile, 'aal2');
  }
}
