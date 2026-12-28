import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mysql from 'mysql2/promise';

async function updateDb() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'serawitlaw_db'
  });

  try {
    try {
      await conn.query('ALTER TABLE `tenants` ADD COLUMN `tagline` VARCHAR(255) NULL;');
    } catch (e) {
      if (!e.message.includes('Duplicate column')) console.log('tagline col note:', e.message);
    }
    try {
      await conn.query('ALTER TABLE `tenants` ADD COLUMN `branding` JSON NULL;');
    } catch (e) {
      if (!e.message.includes('Duplicate column')) console.log('branding col note:', e.message);
    }

    const defaultBranding = {
      firm_name: 'Practice Portal& Practice Management Portal',
      short_name: 'Practice Portal',
      attorney_name: 'Managing Attorney',
      title: 'Attorney at Law',
      credentials: 'LL.M',
      tagline: 'We help people and families throughout Washington and New York State.',
      bio: "Mr. Abebe has been in the legal profession since 2004. His first job after law school was teaching laws. He taught on various areas of laws for three years before he won full scholarship from the University Of San Francisco School of Law to do his second degree in law. He earned his Master's Degree in law (LL.M) in 2008. Prior to opening his own law firm, Mr. Abebe worked with various law offices.\n\nMr. Abebe is admitted to practice law in the states of Washington and New York. He is a member of the Washington State Bar Association, the New York State Bar Association, and the American Immigration Lawyers Association. He is also an Eagle Member of the Washington State Association for Justice.\n\nHis practice emphasizes on car accidents, personal injury, medical mistakes, immigration, and family laws.",
      years_experience: new Date().getFullYear() - 2004,
      consultation_fee: 100,
      phone: '(206) 953-2098',
      office_phone: '(206) 802-5090',
      email: 'contact@practiceportal.com',
      address: '5611 University Way NE, #100B, Seattle, WA 98105',
      locations: [
        {
          name: 'Seattle Office',
          address: '5611 University Way NE, #100B',
          city: 'Seattle',
          state: 'WA',
          zip: '98105',
          phone: '(206) 953-2098',
          officePhone: '(206) 802-5090'
        }
      ],
      bar_associations: [
        'Washington State Bar Association',
        'New York State Bar Association',
        'American Immigration Lawyers Association',
        'Washington State Association for Justice (Eagle Member)'
      ],
      practice_areas_summary: 'Immigration · Personal Injury · Family Law'
    };

    await conn.query(
      `UPDATE \`tenants\` SET 
        subdomain = COALESCE(subdomain, 'serawitlaw'),
        tagline = COALESCE(tagline, 'We help people and families throughout Washington and New York State.'),
        branding = ?
       WHERE id = '00000000-0000-0000-0000-000000000001'`,
      [JSON.stringify(defaultBranding)]
    );
    console.log('Default tenant branding seeded successfully.');
  } finally {
    await conn.end();
  }
}

updateDb().catch(console.error);
