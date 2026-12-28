import { sequelize } from '../backend/src/config/database.js';

async function main() {
  const [clients] = await sequelize.query("SELECT id, full_name, email FROM clients WHERE full_name LIKE '%Carter%' OR full_name LIKE '%Lee%' OR full_name LIKE '%Ramirez%' OR full_name LIKE '%Kim%'");
  console.log("Clients:", clients);

  const [matters] = await sequelize.query("SELECT id, title, case_type, stage FROM matters WHERE title LIKE '%Carter%' OR title LIKE '%Lee%' OR title LIKE '%Slip%' OR title LIKE '%Grocery%' OR title LIKE '%Workplace%'");
  console.log("Matters matching:", matters);

  process.exit();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

