import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { CONTENT_DEFAULTS, CONTENT_KEYS, CONTENT_LABELS, CONTENT_SCHEMAS } from '../src/admin/content.schema';
import { defaults } from '../src/admin/common';

const db = new PrismaClient();
const id = (value: number) => 'd30a0000-0000-4000-8000-' + String(value).padStart(12, '0');
const date = (days: number) => new Date(Date.now() + days * 86400000);

async function seed() {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    !process.argv.includes('--local-demo') ||
    !['127.0.0.1', 'localhost', 'postgres'].includes(url.hostname) ||
    url.pathname !== '/platform_db'
  ) {
    throw new Error('Demo seeding is restricted to the local platform database.');
  }
  const passwordHash = await bcrypt.hash(
    process.env.SEED_SALES_PASSWORD || randomBytes(32).toString('hex'),
    12,
  );
  await db.$transaction(
    async (tx) => {
      await tx.platformSetting.upsert({
        where: { key: 'platform' },
        update: {},
        create: { key: 'platform', value: defaults },
      });
      const snapshot: Record<string, Prisma.InputJsonValue> = {};
      for (const key of CONTENT_KEYS) {
        const body = CONTENT_SCHEMAS[key].parse(CONTENT_DEFAULTS[key]);
        const row = await tx.platformContentEntry.upsert({
          where: { key },
          update: {},
          create: { key, title: CONTENT_LABELS[key], body, published: true, publishedAt: new Date() },
        });
        if (row.published && row.body) snapshot[key] = row.body;
      }
      if (!(await tx.platformRelease.count()) && Object.keys(snapshot).length === CONTENT_KEYS.length) {
        await tx.platformRelease.create({
          data: { id: id(1), publishedBy: 'Local demo', note: 'Initial website content', snapshot },
        });
      }
      for (const [i, name, monthly, yearly] of [
        [1, 'Essential', 49, 39],
        [2, 'Practice', 89, 75],
      ] as const) {
        await tx.platformPlan.upsert({
          where: { id: id(10 + i) },
          update: {},
          create: {
            id: id(10 + i),
            key: 'demo-' + i,
            name,
            monthlyPrice: monthly,
            yearlyPrice: yearly,
            sortOrder: i,
            highlight: i === 2,
            tagline: i === 1 ? 'For small firms' : 'For growing teams',
            displayFeatures: [
              'Client portal',
              'Matter tracking',
              ...(i === 2 ? ['Billing and reporting'] : []),
            ],
          },
        });
      }
      const sales = await tx.platformAdminUser.upsert({
        where: { id: id(2) },
        update: {},
        create: {
          id: id(2),
          role: 'SALES',
          fullName: 'Demo Sales',
          email: 'sales.demo@example.test',
          passwordHash,
        },
      });
      const affiliate = await tx.affiliatePartner.upsert({
        where: { adminUserId: sales.id },
        update: {},
        create: {
          id: id(3),
          adminUserId: sales.id,
          commissionRate: 15,
          referralCode: 'DEMO-LAW',
          payoutMode: 'ADMIN_APPROVAL',
        },
      });
      await tx.salesRegistration.upsert({
        where: { email: 'sales.applicant@example.test' },
        update: {
          fullName: 'Pending Sales Applicant',
          status: 'PENDING',
          rejectionReason: null,
          reviewedAt: null,
          reviewedById: null,
        },
        create: {
          email: 'sales.applicant@example.test',
          fullName: 'Pending Sales Applicant',
          passwordHash,
          status: 'PENDING',
        },
      });
      const firms = [
        ['Cedar Legal Demo', 'ACTIVE', 'Alex Reed'],
        ['Harbor Law Demo', 'TRIAL', 'Taylor Hale'],
        ['Summit Law Demo', 'PAST_DUE', 'Sam Bell'],
      ];
      for (const [i, [name, status, ownerName]] of firms.entries()) {
        const firmId = id(100 + i);
        const ownerEmail = 'owner' + i + '@example.test';
        await tx.platformFirm.upsert({
          where: { id: firmId },
          update: {},
          create: {
            id: firmId,
            name,
            status,
            slug: 'local-demo-' + i,
            ownerName,
            ownerEmail,
            city: 'Seattle',
            state: 'WA',
            practiceAreas: ['family-law', 'immigration'],
            trialEndsAt: i === 1 ? date(7) : null,
            createdAt: date(-60 + i),
            founding: i === 0,
            users: {
              create: [
                { name: ownerName, email: ownerEmail, role: 'OWNER', status: 'ACTIVE' },
                {
                  name: 'Demo Attorney ' + (i + 1),
                  email: 'attorney' + i + '@example.test',
                  role: 'ATTORNEY',
                  status: 'ACTIVE',
                },
              ],
            },
          },
        });
        await tx.platformSubscription.upsert({
          where: { id: id(200 + i) },
          update: {},
          create: {
            id: id(200 + i),
            firmId,
            planId: id(i === 0 ? 12 : 11),
            seats: 2,
            status: i === 1 ? 'TRIALING' : status,
            currentPeriodEnd: date(i === 1 ? 7 : 22),
            unitPrice: i === 0 ? 89 : 49,
            createdAt: date(-25),
          },
        });
        if (i !== 1)
          await tx.platformInvoice.upsert({
            where: { id: id(300 + i) },
            update: {},
            create: {
              id: id(300 + i),
              firmId,
              amount: i === 0 ? 178 : 98,
              number: 'DEMO-00' + (i + 1),
              status: 'OPEN',
              createdAt: date(-10),
              dueDate: date(i === 0 ? 14 : -4),
            },
          });
        await tx.platformTicket.upsert({
          where: { id: id(400 + i) },
          update: {},
          create: {
            id: id(400 + i),
            firmId,
            requesterName: ownerName,
            email: ownerEmail,
            subject: ['Workspace setup', 'Team onboarding', 'Invoice question'][i],
            message: 'Could you help us review our setup?',
            priority: i === 2 ? 'URGENT' : 'NORMAL',
            category: i === 2 ? 'BILLING' : 'ONBOARDING',
            status: i === 1 ? 'PENDING' : 'OPEN',
          },
        });
      }
      for (const [i, status] of ['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'PILOT', 'WON', 'LOST'].entries()) {
        await tx.platformLead.upsert({
          where: { id: id(500 + i) },
          update: {},
          create: {
            id: id(500 + i),
            status,
            firmId: i === 4 ? id(100) : null,
            fullName: 'Demo Contact ' + (i + 1),
            email: 'lead' + i + '@example.test',
            firmName: i === 4 ? firms[0][0] : 'Example Practice ' + (i + 1),
            kind: i === 3 ? 'PILOT' : 'DEMO',
            practiceAreas: ['immigration'],
            createdAt: date(-i),
            notes: { create: { body: 'Sample intake for the local demo.', authorName: 'Demo Sales' } },
          },
        });
      }
      for (const n of [0, 4])
        await tx.referralAttribution.upsert({
          where: { id: id(600 + n) },
          update: {},
          create: {
            id: id(600 + n),
            affiliateId: affiliate.id,
            leadId: id(500 + n),
            referralCode: affiliate.referralCode,
            firmId: n === 4 ? id(100) : null,
            status: n === 4 ? 'SIGNED_UP' : 'LEAD_SUBMITTED',
          },
        });
      await tx.platformAudit.upsert({
        where: { id: id(700) },
        update: {},
        create: {
          id: id(700),
          summary: 'Local demonstration records created',
          action: 'seed',
          entityType: 'settings',
          actorEmail: 'Local demo',
        },
      });
    },
    { timeout: 30000 },
  );
  console.log('Demo seed complete. Existing records retained.');
}
seed()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
