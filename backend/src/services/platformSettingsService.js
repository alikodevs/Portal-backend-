import { z } from 'zod';
import PlatformSetting from '../models/PlatformSetting.js';

export const platformSettingsSchema = z.object({
  leadNotifyEmails: z.array(z.string().email()).max(10).default([]),
  supportEmail: z.string().email().or(z.literal('')).default(''),
  foundingPlaces: z.number().int().min(0).max(1000).default(25),
  foundingDiscountPercent: z.number().int().min(0).max(100).default(20),
  foundingDiscountMonths: z.number().int().min(0).max(60).default(12),
  trialDays: z.number().int().min(0).max(90).default(30),
  stripeFoundingCouponId: z.string().default(''),
  sendLeadAutoReply: z.boolean().default(true),
});

export async function getSettings() {
  const row = await PlatformSetting.findByPk('platform');
  return platformSettingsSchema.parse(row?.value ?? {});
}

export async function saveSettings(value) {
  await PlatformSetting.upsert({ key: 'platform', value });
}
