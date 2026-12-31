import { ForbiddenException, HttpException } from '@nestjs/common';
import { authenticator } from 'otplib';
import type { StripeStore } from './stripe-store';

export class StripeAdmin {
  constructor(private readonly store: StripeStore) {}

  async member(req: any) {
    const { id, tenant_id: tenant, user_type } = req.user;
    if (!tenant || !id || user_type !== 'staff' || req.user.aal !== 'aal2') throw new ForbiddenException();
    const member = await this.store.run(
      tenant,
      async (db) =>
        (
          await db.query(
            `SELECT m.*, f.secret_ref,f.confirmed FROM tenant_memberships m LEFT JOIN stripe_mfa f USING(tenant_id,user_id)
      WHERE m.user_id=$1 AND m.tenant_id=$2 AND m.role IN ('FIRM_ADMIN','SUPER_ADMIN')`,
            [id, tenant],
          )
        ).rows[0],
    );
    if (!member) throw new ForbiddenException();
    return member;
  }

  async authorize(req: any, code: string, action: string) {
    const m = await this.member(req);
    if (!m.confirmed && action !== 'confirm-enrollment')
      throw new ForbiddenException('Verify your payment authenticator first.');
    if (!m.secret_ref || typeof code !== 'string' || !/^\d{6}$/.test(code))
      throw new ForbiddenException('A fresh authenticator code is required');
    const reserved = await this.store.run(m.tenant_id, (db) =>
      db.query(
        `UPDATE stripe_mfa SET
        attempts=CASE WHEN window_start <= now()-interval '5 minutes' THEN 1 ELSE attempts+1 END,
        window_start=CASE WHEN window_start <= now()-interval '5 minutes' THEN now() ELSE window_start END
       WHERE tenant_id=$1 AND user_id=$2 AND secret_ref=$3
         AND (attempts < 5 OR window_start <= now()-interval '5 minutes')`,
        [m.tenant_id, m.user_id, m.secret_ref],
      ),
    );
    if (!reserved.rowCount)
      throw new HttpException('Wait five minutes before trying another payment code.', 429);
    const epoch = Date.now();
    const secret = this.store.read(m.tenant_id, 'mfa/' + m.user_id, m.secret_ref);
    if (!authenticator.clone({ epoch }).check(code, secret))
      throw new ForbiddenException('Enter the current code from your payment authenticator.');
    await this.store.run(m.tenant_id, async (db) => {
      const r = await db.query(
        `UPDATE stripe_mfa SET confirmed=true,last_step=$3,attempts=0,window_start=now() WHERE tenant_id=$1 AND user_id=$2
      AND last_step<$3 AND secret_ref=$4`,
        [m.tenant_id, m.user_id, Math.floor(epoch / 30000), m.secret_ref],
      );
      if (!r.rowCount) throw new ForbiddenException('Use the next authenticator code');
      await db.query('INSERT INTO stripe_audit(tenant_id,actor,action) VALUES($1,$2,$3)', [
        m.tenant_id,
        m.user_id,
        action,
      ]);
    });
    return m.tenant_id as string;
  }
}
