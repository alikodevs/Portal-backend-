import { Body, Controller, Delete, Param, Post, Req } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { PushService } from './push.service';

class RegisterDeviceDto {
  @IsString() token!: string;
  @IsOptional() @IsString() platform?: string;
}

@Controller('api/notifications/devices')
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Post()
  async register(@Req() req: any, @Body() dto: RegisterDeviceDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const userType = req.user?.role === 'CLIENT' || req.user?.user_type === 'client' ? 'CLIENT' : 'STAFF';
    const device = await this.pushService.registerDevice(
      tenantId,
      req.user.id,
      userType,
      dto.token,
      dto.platform || 'web',
    );
    return { success: true, data: device };
  }

  @Delete(':token')
  async unregister(@Req() req: any, @Param('token') token: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    await this.pushService.unregisterDevice(tenantId, token);
    return { success: true, message: 'Device unregistered' };
  }
}
