import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PlatformAdminUser } from '@prisma/client/platform';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { authenticator } from 'otplib';
import { z } from 'zod';
import { type Actor, email, text } from '../admin/common';
import { hashInvite } from '../admin/team.controller';
import { Public } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

const password = z.string().min(10).max(72);
const qrCode: { toDataURL(uri: string): Promise<string> } = require('qrcode');

@Controller('api/platform/admin/auth')
export class AuthController {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private async session(user: PlatformAdminUser) {
    const { id, email, role, version } = user;
    const token = await this.jwt.signAsync({ id, email, role, version, user_type: 'platform_admin' });
    return {
      success: true,
      token,
      admin: { id, email, role, full_name: user.fullName, totpEnabled: user.totpEnabled },
    };
  }

  @Public()
  @Post('login')
  async login(@Body() body: unknown) {
    const input = z.object({ email, password: z.string(), code: z.string().optional() }).parse(body);
    const user = await this.db.platformAdminUser.findUnique({ where: { email: input.email } });
    if (!user || user.status !== 'ACTIVE' || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid platform credentials');
    }
    if (user.totpEnabled) {
      if (!input.code) return { needsCode: true };
      if (!user.totpSecret || !authenticator.check(input.code, user.totpSecret))
        throw new UnauthorizedException('Invalid verification code.');
    }
    await this.db.platformAdminUser.update({
      where: { id: user.id, version: user.version },
      data: { lastLoginAt: new Date() },
    });
    return this.session(user);
  }

  @Get('me')
  me(@Req() req: Actor) {
    return { success: true, admin: req.user };
  }

  private async check(req: Actor, current?: string) {
    const user = await this.db.platformAdminUser.findUniqueOrThrow({ where: { id: req.user.id } });
    if (!current || !(await bcrypt.compare(current, user.passwordHash)))
      throw new BadRequestException('Current password is incorrect.');
  }

  private async change(
    req: Actor,
    data: Partial<
      Pick<PlatformAdminUser, 'email' | 'fullName' | 'passwordHash' | 'totpEnabled' | 'totpSecret'>
    >,
  ) {
    return this.session(
      await this.db.platformAdminUser.update({
        where: { id: req.user.id, version: req.user.version },
        data: { ...data, version: { increment: 1 } },
      }),
    );
  }

  @Patch('me')
  async update(@Req() req: Actor, @Body() body: unknown) {
    const input = z
      .object({ name: text, email: email.optional(), password: z.string().optional() })
      .parse(body);
    if (input.email) await this.check(req, input.password);
    return this.change(req, { fullName: input.name, email: input.email });
  }

  @Post('logout')
  async logout(@Req() req: Actor) {
    await this.db.platformAdminUser.updateMany({
      where: { id: req.user.id, version: req.user.version },
      data: { version: { increment: 1 } },
    });
    return { ok: true };
  }

  @Post('password')
  async changePassword(@Req() req: Actor, @Body() body: unknown) {
    const input = z.object({ current: z.string(), next: password }).parse(body);
    await this.check(req, input.current);
    return this.change(req, { passwordHash: await bcrypt.hash(input.next, 12) });
  }

  @Post('2fa/setup')
  async setup(@Req() req: Actor) {
    const secret = authenticator.generateSecret();
    await this.db.platformAdminUser.update({
      where: { id: req.user.id, totpEnabled: false },
      data: { totpSecret: secret },
    });
    return { secret, qr: await qrCode.toDataURL(authenticator.keyuri(req.user.email, 'SerawitLaw', secret)) };
  }

  @Post('2fa/enable')
  async enable(@Req() req: Actor, @Body('code') code: string) {
    const user = await this.db.platformAdminUser.findUniqueOrThrow({ where: { id: req.user.id } });
    if (!user.totpSecret || user.totpEnabled || !authenticator.check(text.parse(code), user.totpSecret)) {
      throw new BadRequestException('Invalid verification code.');
    }
    return this.change(req, { totpEnabled: true, totpSecret: user.totpSecret });
  }

  @Post('2fa/disable')
  async disable(@Req() req: Actor, @Body('password') current: string) {
    await this.check(req, current);
    return this.change(req, { totpEnabled: false, totpSecret: null });
  }

  private invitation(token: string) {
    return { inviteHash: hashInvite(token), status: 'INVITED', inviteExpires: { gt: new Date() } };
  }

  @Public()
  @Get('invite/:token')
  async invite(@Param('token') token: string) {
    const user = await this.db.platformAdminUser.findFirst({ where: this.invitation(token) });
    if (!user) throw new NotFoundException('This invitation is invalid or expired.');
    return { name: user.fullName, email: user.email };
  }

  @Public()
  @Post('accept-invite')
  async accept(@Body() body: unknown) {
    const input = z.object({ token: text, email, name: text, password }).parse(body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await this.db.$transaction(async (tx) => {
      const accepted = await tx.platformAdminUser.updateMany({
        where: { ...this.invitation(input.token), email: input.email },
        data: { status: 'ACTIVE', passwordHash, fullName: input.name, inviteHash: null, inviteExpires: null },
      });
      if (!accepted.count) throw new BadRequestException('This invitation is invalid or expired.');
      const account = await tx.platformAdminUser.findUniqueOrThrow({ where: { email: input.email } });
      if (account.role === 'SALES') {
        const setting = await tx.platformSetting.findUnique({
          where: { key: 'affiliate_default_commission_rate' },
        });
        const rate = (setting?.value as { rate?: number } | null)?.rate ?? 15;
        await tx.affiliatePartner.create({
          data: {
            adminUserId: account.id,
            commissionRate: rate,
            referralCode: randomBytes(8).toString('hex').toUpperCase(),
          },
        });
      }
      return account;
    });
    return this.session(user);
  }
}
