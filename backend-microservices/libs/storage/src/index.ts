import { Global, Injectable, Module } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface StorageSaveResult {
  driver: 'local';
  url: string;
  key: string;
}

@Injectable()
export class StorageService {
  private readonly root = path.resolve(process.cwd(), process.env.UPLOAD_ROOT || 'uploads');

  async saveLocal(tenantId: string, fileName: string, buffer: Buffer): Promise<string> {
    const res = await this.saveFile(tenantId, fileName, buffer);
    return res.url;
  }

  async saveFile(tenantId: string, fileName: string, buffer: Buffer): Promise<StorageSaveResult> {
    const safeTenant = path.basename(tenantId || 'default');
    const safeName = `${Date.now()}_${path.basename(fileName)}`;
    const key = `${safeTenant}/${safeName}`;

    const dir = path.join(this.root, safeTenant);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, safeName), buffer);
    return { driver: 'local', key, url: `/uploads/${key}` };
  }

  resolveSafePath(tenantFolder: string, fileName: string): string {
    const safeTenant = path.basename(tenantFolder);
    const safeFile = path.basename(fileName);
    return path.join(this.root, safeTenant, safeFile);
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
