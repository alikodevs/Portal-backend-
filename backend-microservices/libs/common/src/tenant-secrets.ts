import { ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const VERSION = 'vps1';
const unavailable = () => new ServiceUnavailableException('Protected secret unavailable. Check the server key file.');

// Each line is one 256-bit hex key. New ciphertext always uses the first line.
export class TenantSecrets {
  private readonly keys = new Map<string, Buffer>();
  private readonly active: string;

  constructor(file: string) {
    try {
      const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/);
      for (const line of lines) {
        if (!/^[a-f0-9]{64}$/i.test(line)) throw unavailable();
        const key = Buffer.from(line, 'hex');
        const id = createHash('sha256').update(key).digest('hex').slice(0, 24);
        this.keys.set(id, key);
      }
      this.active = this.keys.keys().next().value!;
    } catch {
      throw unavailable();
    }
  }

  private context(id: string, tenant: string, purpose: string) {
    if (!tenant || !purpose) throw unavailable();
    return Buffer.from(JSON.stringify([VERSION, id, tenant, purpose]));
  }

  seal(tenant: string, purpose: string, value: string): string {
    if (!value) throw unavailable();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.keys.get(this.active)!, iv);
    cipher.setAAD(this.context(this.active, tenant, purpose));
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const payload = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
    return [VERSION, this.active, payload.toString('base64url')].join('.');
  }

  open(tenant: string, purpose: string, envelope: string): string {
    try {
      const parts = envelope.split('.');
      const [version, id, encoded] = parts;
      const key = this.keys.get(id);
      if (parts.length !== 3 || version !== VERSION || !key) throw unavailable();
      const bytes = Buffer.from(encoded, 'base64url');
      if (bytes.length <= 28 || bytes.toString('base64url') !== encoded) throw unavailable();
      const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12), { authTagLength: 16 });
      decipher.setAAD(this.context(id, tenant, purpose));
      decipher.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
    } catch {
      throw unavailable();
    }
  }
}
