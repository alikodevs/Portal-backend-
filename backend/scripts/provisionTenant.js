import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import mysql from 'mysql2/promise';
import { Sequelize } from 'sequelize';
import * as defaultModels from '../src/models/index.js';
import { buildTenantModels } from '../src/config/tenantDb.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const {
  DB_HOST = '127.0.0.1',
  DB_PORT = 3306,
  DB_USER = 'root',
  DB_PASSWORD = '',
  DB_NAME = 'serawitlaw_db',
} = process.env;

/**
 * Parse CLI args into an options object
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {};
  for (const arg of args) {
    if (arg.startsWith('--')) {
      const [key, ...vals] = arg.slice(2).split('=');
      options[key] = vals.join('=');
    }
  }
  return options;
}

export async function provisionTenant(config = {}) {
  const {
    name = config.name || 'Garcia Immigration Law',
    slug = config.slug || 'garcialaw',
    email = config.email || 'info@garcialaw.com',
    phone = config.phone || '(310) 555-0199',
    address = config.address || '100 Wilshire Blvd, Suite 400, Santa Monica, CA 90401',
    primaryColor = config.primaryColor || '#0c2340',
    secondaryColor = config.secondaryColor || '#c59b27',
    tagline = config.tagline || 'Dedicated Immigration Advocates for Southern California.',
    attorneyName = config.attorneyName || 'Elena Garcia',
    credentials = config.credentials || 'J.D., UCLA School of Law',
    bio = config.bio ||
      'Elena Garcia has over 15 years of experience fighting for immigrant families, employment visas, and asylum seekers across California and the federal immigration courts.',
    adminEmail = config.adminEmail || 'admin@garcialaw.com',
    adminName = config.adminName || 'Elena Garcia',
  } = config;

  const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const targetDbName = `lawfirm_${cleanSlug}`;
  const tenantId = config.id || crypto.randomUUID();

  console.log(`\n========================================`);
  console.log(`Provisioning New Tenant Database: "${targetDbName}"`);
  console.log(`Firm: ${name} (${cleanSlug})`);
  console.log(`========================================\n`);

  // 1. Connect to MySQL Server (to create DB)
  const rootConn = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
  });

  try {
    // 2. Create the target tenant database
    console.log(`[1/4] Ensuring database \`${targetDbName}\` exists in MySQL...`);
    await rootConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${targetDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } finally {
    await rootConn.end();
  }

  // 3. Connect via Sequelize to target DB and sync all tables
  console.log(`[2/4] Syncing all Sequelize models and tables to \`${targetDbName}\`...`);
  const tenantSequelize = new Sequelize(targetDbName, DB_USER, DB_PASSWORD, {
    host: DB_HOST,
    port: Number(DB_PORT),
    dialect: 'mysql',
    logging: false,
    define: {
      timestamps: false,
      underscored: true,
      freezeTableName: true,
    },
  });

  const tenantModels = buildTenantModels(tenantSequelize, defaultModels);
  await tenantSequelize.sync({ alter: true });
  console.log(`[3/4] Database schema synced successfully for all tables.`);

  // 4. Seed the Tenant record
  console.log(`[4/4] Seeding firm branding & configuration...`);
  const branding = {
    firm_name: name,
    short_name: name.replace(/Law Offices of /i, '').replace(/ Law/i, ' Law'),
    attorney_name: attorneyName,
    title: 'Managing Attorney',
    credentials: credentials,
    tagline: tagline,
    bio: bio,
    years_experience: 15,
    consultation_fee: 150,
    phone: phone,
    office_phone: phone,
    email: email,
    address: address,
    locations: [
      {
        name: 'Main Office',
        address: address.split(',')[0] || address,
        city: 'Santa Monica',
        state: 'CA',
        zip: '90401',
        phone: phone,
        officePhone: phone,
      },
    ],
    bar_associations: [
      'State Bar of California',
      'American Immigration Lawyers Association (AILA)',
      'Los Angeles County Bar Association',
    ],
    practice_areas_summary: 'Immigration · Visas · Citizenship · Asylum',
  };

  await tenantModels.Tenant.upsert({
    id: tenantId,
    name,
    subdomain: cleanSlug,
    logo_url: null,
    tagline,
    branding,
    primary_color: primaryColor,
    secondary_color: secondaryColor,
    contact_email: email,
    phone,
    address,
    time_zone: 'America/Los_Angeles',
    enabled_modules: [
      'GREEN_CARD',
      'CITIZENSHIP',
      'TPS',
      'FAMILY_PETITION',
      'ASYLUM',
      'OTHER_IMMIGRATION',
    ],
  });

  // Also register in master database `serawitlaw_db`
  try {
    const masterConn = await mysql.createConnection({
      host: DB_HOST,
      port: Number(DB_PORT),
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
    });
    try {
      await masterConn.query(
        `INSERT INTO \`tenants\` (
          id, name, subdomain, logo_url, tagline, branding,
          primary_color, secondary_color, contact_email, phone, address, time_zone, enabled_modules
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          tagline = VALUES(tagline),
          branding = VALUES(branding),
          primary_color = VALUES(primary_color),
          secondary_color = VALUES(secondary_color),
          contact_email = VALUES(contact_email),
          phone = VALUES(phone),
          address = VALUES(address);`,
        [
          tenantId,
          name,
          cleanSlug,
          null,
          tagline,
          JSON.stringify(branding),
          primaryColor,
          secondaryColor,
          email,
          phone,
          address,
          'America/Los_Angeles',
          JSON.stringify([
            'GREEN_CARD',
            'CITIZENSHIP',
            'TPS',
            'FAMILY_PETITION',
            'ASYLUM',
            'OTHER_IMMIGRATION',
          ]),
        ]
      );
    } finally {
      await masterConn.end();
    }
  } catch (e) {
    console.warn(`[Warning] Could not duplicate tenant row into master DB: ${e.message}`);
  }

  // Seed Admin Profile in the new tenant DB
  const profileId = crypto.randomUUID();
  await tenantModels.Profile.upsert({
    id: profileId,
    tenant_id: tenantId,
    email: adminEmail,
    full_name: adminName,
    role: 'FIRM_ADMIN',
    phone,
  });

  await tenantSequelize.close();

  console.log(`\n========================================`);
  console.log(`SUCCESS! Tenant Database Ready:`);
  console.log(`- Database Name: ${targetDbName}`);
  console.log(`- Tenant ID:     ${tenantId}`);
  console.log(`- Subdomain:     ${cleanSlug}`);
  console.log(`- Admin Email:   ${adminEmail}`);
  console.log(`- Primary Color: ${primaryColor}`);
  console.log(`- Accent Color:  ${secondaryColor}`);
  console.log(`\nTest Access Options:`);
  console.log(`1. Frontend URL:   http://localhost:8080/?tenant=${cleanSlug}`);
  console.log(`2. Backend Header: x-tenant-slug: ${cleanSlug}`);
  console.log(`========================================\n`);

  return {
    success: true,
    database: targetDbName,
    tenantId,
    subdomain: cleanSlug,
    adminEmail,
  };
}

// Allow direct CLI execution
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cliArgs = parseArgs();
  provisionTenant(cliArgs)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Provisioning failed:', err);
      process.exit(1);
    });
}
