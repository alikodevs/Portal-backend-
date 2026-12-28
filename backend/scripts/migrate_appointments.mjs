import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const {
  DB_HOST = '127.0.0.1',
  DB_PORT = 3306,
  DB_USER = 'root',
  DB_PASSWORD = '',
} = process.env;

const databases = [
  'serawitlaw_db',
  'lawfirm_garcialaw',
  'lawfirm_mengistu',
  'lawfirm_rostova',
];

async function migrate() {
  console.log('--- Migrating appointments table across tenant databases ---');
  const connection = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT),
    user: DB_USER,
    password: DB_PASSWORD,
  });

  for (const dbName of databases) {
    try {
      console.log(`\nMigrating database: ${dbName}...`);
      await connection.query(`USE \`${dbName}\`;`);

      // Check existing columns in appointments table
      const [cols] = await connection.query(`SHOW COLUMNS FROM \`appointments\`;`);
      const existingCols = new Set(cols.map((c) => c.Field));

      // 1. Update status enum
      console.log('Updating status enum definition...');
      await connection.query(`
        ALTER TABLE \`appointments\` 
        MODIFY COLUMN \`status\` ENUM('REQUESTED', 'ACCEPTED_PENDING_PAYMENT', 'CONFIRMED', 'BOOKED', 'RESCHEDULE_PROPOSED', 'COMPLETED', 'CANCELLED', 'NO_SHOW') DEFAULT 'BOOKED';
      `);

      // 2. Add columns if missing
      const columnsToAdd = [
        { name: 'reference_number', def: 'VARCHAR(50) NULL' },
        { name: 'consultation_type', def: "ENUM('VIDEO', 'IN_PERSON', 'PHONE') DEFAULT 'VIDEO'" },
        { name: 'consultation_fee', def: 'DECIMAL(10,2) DEFAULT 150.00' },
        { name: 'payment_status', def: "ENUM('UNPAID', 'PENDING', 'PAID', 'REFUNDED') DEFAULT 'UNPAID'" },
        { name: 'payment_id', def: 'CHAR(36) NULL' },
        { name: 'invoice_id', def: 'CHAR(36) NULL' },
        { name: 'meeting_link', def: 'TEXT NULL' },
        { name: 'google_calendar_event_id', def: 'VARCHAR(255) NULL' },
        { name: 'issue_brief', def: 'TEXT NULL' },
        { name: 'proposed_date_time', def: 'DATETIME NULL' },
        { name: 'proposed_by', def: "ENUM('CLIENT', 'ATTORNEY') NULL" },
        { name: 'reschedule_count', def: 'INT DEFAULT 0' },
        { name: 'no_show_reported_by', def: "ENUM('CLIENT', 'ATTORNEY') NULL" },
        { name: 'fault_party', def: "ENUM('CLIENT', 'ATTORNEY') NULL" },
      ];

      for (const col of columnsToAdd) {
        if (!existingCols.has(col.name)) {
          console.log(`Adding column: ${col.name}`);
          await connection.query(`ALTER TABLE \`appointments\` ADD COLUMN \`${col.name}\` ${col.def};`);
        } else {
          console.log(`Column ${col.name} already exists.`);
        }
      }

      console.log(`Database ${dbName} migrated successfully.`);
    } catch (err) {
      console.error(`Error migrating ${dbName}:`, err.message);
    }
  }

  await connection.end();
  console.log('\nAll tenant databases migrated!');
}

migrate().catch(console.error);

