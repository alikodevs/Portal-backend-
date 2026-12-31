import { randomInt, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { FileInterceptor } from '@nestjs/platform-express';
import { portalFields } from '@workspace/common';
import { verifyStoredPassword } from './password';
import {
  UseInterceptors,
  UploadedFile,
  Param,
  Res,
  NotFoundException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  Put,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsBoolean, IsIn, IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import * as bcrypt from 'bcrypt';
import { getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { AllowStaffChallenge, Public } from '@workspace/auth';
import { StaffMfa } from './staff-mfa';
import { EventBusService } from '@workspace/event-bus';
import { DomainEvents } from '@workspace/contracts';
import { PrismaService } from '../prisma/prisma.service';

class StaffCodeDto {
  @IsString() @Matches(/^[0-9]{6}$/) code!: string;
}

class LoginDto {
  @IsEmail() email!: string;
  @IsString() password!: string;
  @IsOptional() @IsString() tenant_slug?: string;
  @IsOptional() @IsString() firm_slug?: string;
}

class RegisterDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(6) password!: string;
  @IsOptional() @IsString() full_name?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() tenant_slug?: string;
  @IsOptional() @IsString() firm_slug?: string;
}

class ForgotPasswordDto {
  @IsOptional() @IsIn(['staff', 'client']) user_type?: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() tenant_slug?: string;
  @IsOptional() @IsString() firm_slug?: string;
}

class VerifyResetCodeDto {
  @IsEmail() email!: string;
  @IsString() code!: string;
}

class ResetPasswordDto {
  @IsEmail() email!: string;
  @IsString() code!: string;
  @IsString() @MinLength(6) new_password!: string;
  @IsOptional() @IsString() tenant_slug?: string;
  @IsOptional() @IsString() firm_slug?: string;
}

class GoogleSignInDto {
  @IsOptional() @IsString() id_token?: string;
  @IsOptional() @IsString() idToken?: string;
  @IsOptional() @IsIn(['client', 'staff']) portal?: string;
  @IsOptional() @IsString() tenant_slug?: string;
  @IsOptional() @IsString() firm_slug?: string;
}

class UpdateProfileDto {
  @IsOptional() @IsString() @MinLength(6) password?: string;
  @IsOptional() @IsBoolean() email_notifications?: boolean;
  @IsOptional() @IsString() full_name?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
}

@Controller('api/auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly eventBus: EventBusService,
  ) {}

  @Public()
  @Post('login')
  async login(@Req() req: any, @Body() dto: LoginDto) {
    const slug = (dto.firm_slug || dto.tenant_slug || req.headers['x-tenant-slug'] || 'serawit')
      .toString()
      .toLowerCase();
    const tenant = await this.prisma.tenant.findFirst({ where: { subdomain: slug } });
    if (!tenant) throw new UnauthorizedException('Tenant not found');

    const profile = await this.prisma.profile.findFirst({
      where: { tenantId: tenant.id, email: dto.email.toLowerCase() },
    });
    if (profile && profile.passwordHash && (await verifyStoredPassword(dto.password, profile.passwordHash))) {
      if (!profile.passwordHash.startsWith('$2') && Buffer.byteLength(dto.password) <= 72) {
        await this.prisma.profile.updateMany({
          where: { id: profile.id, passwordHash: profile.passwordHash },
          data: { passwordHash: await bcrypt.hash(dto.password, 10) },
        });
      }
      return this.staffMfa.issue(profile);
    }

    const client = await this.prisma.client.findFirst({
      where: { tenantId: tenant.id, email: dto.email.toLowerCase() },
    });
    if (client && client.passwordHash && (await verifyStoredPassword(dto.password, client.passwordHash))) {
      if (!client.passwordHash.startsWith('$2') && Buffer.byteLength(dto.password) <= 72) {
        await this.prisma.client.updateMany({
          where: { id: client.id, passwordHash: client.passwordHash },
          data: { passwordHash: await bcrypt.hash(dto.password, 10) },
        });
      }
      const token = await this.jwtService.signAsync({
        id: client.id,
        email: client.email,
        role: 'CLIENT',
        tenant_id: tenant.id,
        user_type: 'client',
      });
      return {
        success: true,
        token,
        user: {
          id: client.id,
          email: client.email,
          full_name: client.fullName,
          role: 'CLIENT',
          tenant_id: tenant.id,
          user_type: 'client',
        },
      };
    }

    throw new UnauthorizedException('Invalid email or password');
  }

  @Public()
  @Post('register')
  async register(@Req() req: any, @Body() dto: RegisterDto) {
    const slug = (dto.firm_slug || dto.tenant_slug || req.headers['x-tenant-slug'] || 'serawit')
      .toString()
      .toLowerCase();
    const tenant = await this.prisma.tenant.findFirst({ where: { subdomain: slug } });
    if (!tenant) throw new UnauthorizedException('Tenant not found');

    const existing = await this.prisma.client.findFirst({
      where: { tenantId: tenant.id, email: dto.email.toLowerCase() },
    });
    if (existing) throw new ConflictException('Account already exists');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const client = await this.prisma.$transaction(async (tx) => {
      const created = await tx.client.create({
        data: {
          tenantId: tenant.id,
          email: dto.email.toLowerCase(),
          passwordHash,
          fullName: dto.full_name?.trim() || dto.email.split('@')[0],
          phone: dto.phone ?? null,
        },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: DomainEvents.CLIENT_CREATED,
          tenantId: tenant.id,
          payload: { clientId: created.id, email: created.email, fullName: created.fullName },
        },
      });
      return created;
    });

    const token = await this.jwtService.signAsync({
      id: client.id,
      email: client.email,
      role: 'CLIENT',
      tenant_id: tenant.id,
      user_type: 'client',
    });

    return {
      success: true,
      token,
      user: {
        id: client.id,
        email: client.email,
        full_name: client.fullName,
        role: 'CLIENT',
        tenant_id: tenant.id,
        user_type: 'client',
      },
    };
  }

  @Public()
  @Post('forgot-password')
  async forgotPassword(@Req() req: any, @Body() dto: ForgotPasswordDto) {
    const slug = (dto.firm_slug || dto.tenant_slug || req.headers['x-tenant-slug'] || 'serawit')
      .toString()
      .toLowerCase();
    const tenant = await this.prisma.tenant.findFirst({ where: { subdomain: slug } });
    const email = dto.email.toLowerCase();
    const response = { success: true, message: 'If an account exists, a reset code has been sent.' };
    if (!tenant) return response;
    const where = { tenantId: tenant.id, email };
    const staff = dto.user_type !== 'client' && (await this.prisma.profile.findFirst({ where }));
    const client = !staff && dto.user_type !== 'staff' && (await this.prisma.client.findFirst({ where }));
    if (!staff && !client) return response;
    const code = randomInt(100000, 1000000).toString();

    await this.prisma.passwordResetCode.create({
      data: {
        tenantId: tenant.id,
        accountType: staff ? 'staff' : 'client',
        email: dto.email.toLowerCase(),
        code,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    if (tenant) {
      await this.eventBus.publish(DomainEvents.PASSWORD_RESET_REQUESTED, tenant.id, {
        recipientEmail: dto.email.toLowerCase(),
        code,
      });
    }

    return { success: true, message: 'If an account exists, a reset code has been sent.' };
  }

  @Public()
  @Post('verify-reset-code')
  async verifyResetCode(@Body() dto: VerifyResetCodeDto, @Req() req: any) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { subdomain: String(req.headers['x-tenant-slug'] || 'serawit').toLowerCase() },
    });
    if (!tenant) throw new BadRequestException('Invalid or expired reset code');
    const record = await this.prisma.passwordResetCode.findFirst({
      where: {
        tenantId: tenant.id,
        email: dto.email.toLowerCase(),
        code: dto.code,
        used: false,
        expiresAt: { gt: new Date() },
      },
    });
    if (!record) throw new BadRequestException('Invalid or expired reset code');
    return { success: true, valid: true };
  }

  @Public()
  @Post('reset-password')
  async resetPassword(@Req() req: any, @Body() dto: ResetPasswordDto) {
    const slug = (dto.firm_slug || dto.tenant_slug || req.headers['x-tenant-slug'] || 'serawit')
      .toString()
      .toLowerCase();
    const tenant = await this.prisma.tenant.findFirst({ where: { subdomain: slug } });
    if (!tenant) throw new BadRequestException('Invalid or expired reset code');
    const record = await this.prisma.passwordResetCode.findFirst({
      where: {
        tenantId: tenant.id,
        email: dto.email.toLowerCase(),
        code: dto.code,
        used: false,
        expiresAt: { gt: new Date() },
      },
    });
    if (!record) throw new BadRequestException('Invalid or expired reset code');
    const passwordHash = await bcrypt.hash(dto.new_password, 10);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetCode.update({ where: { id: record.id, used: false }, data: { used: true } });
      const where = { tenantId: tenant.id, email: record.email };
      if (record.accountType === 'staff') await tx.profile.updateMany({ where, data: { passwordHash } });
      else if (record.accountType === 'client') await tx.client.updateMany({ where, data: { passwordHash } });
      else throw new BadRequestException('Request a fresh verification code');
    });

    return { success: true, message: 'Password updated successfully' };
  }

  @Public()
  @Post('google')
  async googleSignIn(@Req() req: any, @Body() dto: GoogleSignInDto) {
    if (!getApps().length) {
      throw new BadRequestException('Firebase Admin is not configured');
    }
    const idToken = dto.idToken || dto.id_token;
    if (!idToken) throw new BadRequestException('Google ID token required');
    const decoded = await getAuth().verifyIdToken(idToken);
    if (!decoded.email_verified) throw new UnauthorizedException('Verified Google email required');
    const email = decoded.email?.toLowerCase();
    if (!email) throw new UnauthorizedException('Google account email missing');

    const slug = (dto.firm_slug || dto.tenant_slug || req.headers['x-tenant-slug'] || 'serawit')
      .toString()
      .toLowerCase();
    const tenant = await this.prisma.tenant.findFirst({ where: { subdomain: slug } });
    if (!tenant) throw new UnauthorizedException('Tenant not found');

    if (dto.portal === 'staff') {
      const profile = await this.prisma.profile.findFirst({ where: { tenantId: tenant.id, email } });
      if (!profile) throw new UnauthorizedException('Staff account not found');
      return this.staffMfa.issue(profile);
    }

    let client = await this.prisma.client.findFirst({ where: { tenantId: tenant.id, email } });
    if (!client) {
      client = await this.prisma.client.create({
        data: {
          tenantId: tenant.id,
          email,
          fullName: decoded.name || email.split('@')[0],
          verifiedEmail: true,
        },
      });
    }

    const token = await this.jwtService.signAsync({
      id: client.id,
      email: client.email,
      role: 'CLIENT',
      tenant_id: tenant.id,
      user_type: 'client',
    });

    return {
      success: true,
      token,
      user: {
        id: client.id,
        email: client.email,
        full_name: client.fullName,
        role: 'CLIENT',
        tenant_id: tenant.id,
        user_type: 'client',
      },
    };
  }

  private get staffMfa() {
    return new StaffMfa(this.prisma, this.jwtService);
  }

  @AllowStaffChallenge()
  @Post('mfa/enroll')
  enrollStaff(@Req() req: any, @Res({ passthrough: true }) res: any) {
    res.setHeader('Cache-Control', 'no-store');
    return this.staffMfa.enroll(req.user);
  }

  @AllowStaffChallenge()
  @Post('mfa/verify')
  verifyStaff(@Req() req: any, @Body() dto: StaffCodeDto) {
    return this.staffMfa.verify(req.user, dto.code);
  }

  @AllowStaffChallenge()
  @Get('me')
  async getMe(@Req() req: any) {
    const where = { id: req.user.id, tenantId: req.user.tenant_id };
    if (req.user.user_type !== 'client') return this.staffMfa.current(req.user);
    const row = await this.prisma.client.findFirst({ where });
    if (!row) throw new UnauthorizedException('Account no longer available');
    return { success: true, user: { role: req.user.role, ...portalFields(row), user_type: req.user.user_type } };
  }

  @Put('profile')
  async updateProfile(@Req() req: any, @Body() dto: UpdateProfileDto) {
    const where = { id: req.user.id, tenantId: req.user.tenant_id };
    const data = {
      fullName: dto.full_name,
      phone: dto.phone,
      emailNotifications: dto.email_notifications,
      passwordHash: dto.password ? await bcrypt.hash(dto.password, 10) : undefined,
    };
    if (req.user.user_type === 'client')
      await this.prisma.client.update({ where, data: { ...data, address: dto.address } });
    else await this.prisma.profile.update({ where, data });
    return this.getMe(req);
  }

  private readonly avatars = path.resolve(process.env.UPLOAD_ROOT || 'uploads', 'avatars');

  @Public()
  @Get('avatars/:file')
  async readAvatar(@Param('file') file: string, @Res() res: any) {
    if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(file)) throw new NotFoundException();
    return res.sendFile(file, { root: this.avatars });
  }

  @Post('avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async avatar(@Req() req: any, @UploadedFile() file: { buffer: Buffer }) {
    const bytes = file?.buffer;
    const ext =
      bytes?.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        ? 'png'
        : bytes?.subarray(0, 3).toString('hex') === 'ffd8ff'
          ? 'jpg'
          : bytes?.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
            ? 'webp'
            : null;
    if (!ext) throw new BadRequestException('A PNG, JPEG or WebP image is required');
    const name = randomUUID() + '.' + ext;
    await fs.mkdir(this.avatars, { recursive: true });
    await fs.writeFile(path.join(this.avatars, name), bytes, { flag: 'wx' });
    const avatarUrl = '/api/auth/avatars/' + name;
    const where = { id: req.user.id, tenantId: req.user.tenant_id };
    if (req.user.user_type === 'client') await this.prisma.client.update({ where, data: { avatarUrl } });
    else await this.prisma.profile.update({ where, data: { avatarUrl } });
    return { ...(await this.getMe(req)), avatar_url: avatarUrl };
  }

  @AllowStaffChallenge()
  @Post('logout')
  async logout() {
    return { success: true, message: 'Logged out' };
  }

  @Public()
  @Get('google/config')
  getGoogleConfig() {
    return {
      success: true,
      enabled: Boolean(process.env.FIREBASE_PROJECT_ID),
      configured: Boolean(getApps().length && process.env.FIREBASE_API_KEY),
      apiKey: process.env.FIREBASE_API_KEY,
      appId: process.env.FIREBASE_APP_ID,
      projectId: process.env.FIREBASE_PROJECT_ID || null,
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || null,
    };
  }
}
