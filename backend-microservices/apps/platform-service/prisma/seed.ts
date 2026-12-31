import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  try {
    const passwordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'PlatformAdmin123!', 10);
    await prisma.platformAdminUser.upsert({
      where: { email: 'admin@serawitlaw.com' },
      update: {},
      create: {
        email: 'admin@serawitlaw.com',
        passwordHash,
        fullName: 'Platform Super Admin',
        role: 'PLATFORM_ADMIN',
      },
    });

    await prisma.platformSetting.upsert({
      where: { key: 'affiliate_default_commission_rate' },
      update: {},
      create: { key: 'affiliate_default_commission_rate', value: { rate: 15 } },
    });

    await prisma.platformPlan.upsert({
      where: { key: 'pro' },
      update: {},
      create: {
        key: 'pro',
        name: 'Pro Plan',
        monthlyPrice: 299,
        features: { maxStaff: 25, immigration: true, billing: true, clientPortal: true },
      },
    });

    console.log('Seeded platform_db successfully.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
