import bcrypt from 'bcryptjs';
import PlatformAdminUser from '../models/PlatformAdminUser.js';
import PlatformContentEntry from '../models/PlatformContentEntry.js';
import PlatformPlan from '../models/PlatformPlan.js';
import { syncPlatformModels } from '../models/index.js';
import { alignPracticeAreasList, CONTENT_DEFAULTS, CONTENT_KEYS } from '../services/platformContentService.js';
import { getSettings, saveSettings } from '../services/platformSettingsService.js';

const DEFAULT_PLANS = [
  {
    code: 'solo',
    name: 'Solo',
    tagline: 'For one attorney',
    monthlyPrice: 49,
    yearlyPrice: 39,
    highlight: false,
    status: 'ACTIVE',
    sortOrder: 1,
    minSeats: 1,
    maxSeats: 1,
    features: [
      'All 8 practice areas',
      'Booking and intake',
      'Client portal, free client logins',
      'Documents and messages',
      'Invoices and payments',
      'Email and chat support',
    ],
  },
  {
    code: 'practice',
    name: 'Practice',
    tagline: 'For firms of 2–20',
    monthlyPrice: 85,
    yearlyPrice: 69,
    highlight: true,
    status: 'ACTIVE',
    sortOrder: 2,
    minSeats: 2,
    maxSeats: 20,
    features: [
      'Everything in Solo',
      'Leads and consultations',
      'Team roles and assignments',
      'Custom case types and stages',
      'Firm dashboard and reports',
      'Live onboarding and import',
    ],
  },
  {
    code: 'growth',
    name: 'Growth',
    tagline: 'Automation, coming soon',
    monthlyPrice: 119,
    yearlyPrice: 99,
    highlight: false,
    status: 'COMING_SOON',
    sortOrder: 3,
    minSeats: 2,
    maxSeats: 20,
    features: [
      'Everything in Practice',
      'Stage rules and automations',
      'E-signature',
      'Conflict check',
      'Firm-branded client portal',
      'Priority support',
    ],
  },
];

export async function ensurePlatformSeeded() {
  await syncPlatformModels();

  for (const p of DEFAULT_PLANS) {
    const existing = await PlatformPlan.findOne({ where: { code: p.code } });
    if (!existing) {
      await PlatformPlan.create(p);
    }
  }

  for (const key of CONTENT_KEYS) {
    const existing = await PlatformContentEntry.findByPk(key);
    if (!existing) {
      await PlatformContentEntry.create({
        key,
        draft: CONTENT_DEFAULTS[key],
        published: CONTENT_DEFAULTS[key],
        publishedAt: new Date(),
      });
    } else if (key === 'practiceAreas') {
      const draftRes = alignPracticeAreasList(existing.draft);
      const pubRes = alignPracticeAreasList(existing.published);
      if (draftRes.changes.length || pubRes.changes.length) {
        await existing.update({
          ...(draftRes.changes.length ? { draft: draftRes.next } : {}),
          ...(pubRes.changes.length ? { published: pubRes.next } : {}),
        });
        console.log('[PlatformSeed] Aligned launch practice areas to canonical names & stages.');
      }
    }
  }

  const settings = await getSettings();
  await saveSettings(settings);

  const adminCount = await PlatformAdminUser.count();
  if (!adminCount) {
    const ownerEmail = (process.env.SEED_OWNER_EMAIL || 'owner@practiceportal.com').trim().toLowerCase();
    const ownerPassword = process.env.SEED_OWNER_PASSWORD || 'PracticePortal2026!';
    await PlatformAdminUser.create({
      email: ownerEmail,
      name: process.env.SEED_OWNER_NAME || 'Platform Owner',
      role: 'OWNER',
      status: 'ACTIVE',
      passwordHash: await bcrypt.hash(ownerPassword, 12),
    });
    console.log(`[PlatformSeed] Created owner ${ownerEmail}`);
  }
}
