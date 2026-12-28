import { sequelize } from '../backend/src/config/database.js';
import crypto from 'crypto';

async function seedPIMatters() {
  const DEFAULT_TENANT = '00000000-0000-0000-0000-000000000001';

  // 1. Clients
  const clientData = [
    { name: 'Sofia Ramirez', email: 'sofia.ramirez@gmail.com', phone: '(206) 555-0192' },
    { name: 'James Carter', email: 'jcarter@gmail.com', phone: '(206) 555-0143' },
    { name: 'Grace Kim', email: 'grace.kim@yahoo.com', phone: '(206) 555-0188' },
    { name: 'Michael Lee', email: 'mlee@gmail.com', phone: '(206) 555-0177' }
  ];

  const clientMap = {};
  for (const c of clientData) {
    const [existing] = await sequelize.query('SELECT id FROM clients WHERE full_name = ? LIMIT 1', { replacements: [c.name] });
    if (existing.length > 0) {
      clientMap[c.name] = existing[0].id;
    } else {
      const id = crypto.randomUUID();
      await sequelize.query(
        'INSERT INTO clients (id, tenant_id, full_name, email, phone, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
        { replacements: [id, DEFAULT_TENANT, c.name, c.email, c.phone] }
      );
      clientMap[c.name] = id;
    }
  }

  // 2. PI Matters
  const piMatters = [
    {
      title: 'Slip & Fall — Grocery',
      client: 'Sofia Ramirez',
      case_type: 'PERSONAL_INJURY',
      stage: 'INTAKE',
      category: 'OTHER_INJURY',
      date: '2026-11-12 14:00:00'
    },
    {
      title: 'Carter v. Metro Transit',
      client: 'James Carter',
      case_type: 'PERSONAL_INJURY',
      stage: 'CONSULT_DONE', // Investigation in PI
      category: 'AUTO_ACCIDENT',
      date: '2026-11-08 10:30:00'
    },
    {
      title: 'Workplace Injury',
      client: 'Grace Kim',
      case_type: 'PERSONAL_INJURY',
      stage: 'DOCS_PENDING', // Medical Treatment in PI
      category: 'WORK_INJURY',
      date: '2026-10-22 09:15:00'
    },
    {
      title: 'Lee — Surgical Error',
      client: 'Michael Lee',
      case_type: 'PERSONAL_INJURY',
      stage: 'DOCS_COMPLETE', // Records Collected in PI
      category: 'MEDICAL_MALPRACTICE',
      date: '2026-10-03 16:45:00'
    }
  ];

  for (const m of piMatters) {
    const clientId = clientMap[m.client];
    const [existing] = await sequelize.query('SELECT id FROM matters WHERE title = ? LIMIT 1', { replacements: [m.title] });
    if (existing.length > 0) {
      await sequelize.query(
        'UPDATE matters SET client_id = ?, stage = ?, updated_at = ? WHERE id = ?',
        { replacements: [clientId, m.stage, m.date, existing[0].id] }
      );
      console.log('Updated matter:', m.title);
    } else {
      const id = crypto.randomUUID();
      await sequelize.query(
        'INSERT INTO matters (id, tenant_id, client_id, title, case_type, stage, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        { replacements: [id, DEFAULT_TENANT, clientId, m.title, m.case_type, m.stage, m.date, m.date] }
      );
      console.log('Inserted matter:', m.title);
    }
  }

  console.log('Seeded PI matters successfully.');
  process.exit();
}

seedPIMatters().catch(err => {
  console.error(err);
  process.exit(1);
});
