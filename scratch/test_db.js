import { sequelize } from '../backend/src/config/database.js';

async function main() {
  const [rows] = await sequelize.query("SELECT id, title, case_type, stage, client_id FROM matters");
  console.log("Total matters:", rows.length);
  const pi = rows.filter(r => r.case_type === 'PERSONAL_INJURY' || r.title.toLowerCase().includes('carter') || r.title.toLowerCase().includes('lee') || r.title.toLowerCase().includes('slip') || r.title.toLowerCase().includes('workplace'));
  console.log("PI matching matters:", pi);
  process.exit();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

