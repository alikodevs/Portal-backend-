import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { PrismaClient as UserPrisma } from '@prisma/client/user';
import { PrismaClient as PracticePrisma } from '@prisma/client/practice';

export async function seed() {
  const password = process.env.SEED_PASSWORD || process.env.DEMO_STAFF_PASSWORD;
  if (!password) throw new Error('Configure SEED_PASSWORD before running the demo seed');
  const userPrisma = new UserPrisma();
  const practicePrisma = new PracticePrisma();

  try {
    const tenant = await userPrisma.tenant.upsert({
      where: { subdomain: 'serawit' },
      update: {},
      create: {
        name: 'Serawit Law Firm',
        subdomain: 'serawit',
        contactEmail: 'info@serawitlaw.com',
        timeZone: 'America/New_York',
      },
    });

    const passwordHash = await bcrypt.hash(password, 10);
    await userPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tenants WHERE id=${tenant.id}::uuid FOR UPDATE`;
      const where = { tenantId: tenant.id, email: 'admin@serawitlaw.com' };
      if (!(await tx.profile.findFirst({ where }))) {
        await tx.profile.create({
          data: { ...where, passwordHash, fullName: 'Serawit Admin', role: 'FIRM_ADMIN' },
        });
      }
    });

    await practicePrisma.$transaction(async (tx) => {
      const lock = 'seed:' + tenant.id;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))`;
      const where = { tenantId: tenant.id, key: 'immigration' };
      const area =
        (await tx.practiceArea.findFirst({ where })) ||
        (await tx.practiceArea.create({ data: { ...where, name: 'Immigration Law', icon: 'Globe' } }));
      const type = { tenantId: tenant.id, practiceAreaId: area.id, key: 'green_card' };
      if (!(await tx.matterType.findFirst({ where: type }))) {
        await tx.matterType.create({ data: { ...type, name: 'Green Card (I-485)', numberPrefix: 'IMM' } });
      }
    });

    console.log(`Seeded tenant ${tenant.name} (${tenant.id})`);
  } finally {
    await userPrisma.$disconnect();
    await practicePrisma.$disconnect();
  }
}

if (require.main === module)
  seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
