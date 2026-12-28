import { sequelize } from '../backend/src/config/database.js';

async function main() {
  await sequelize.query("DELETE FROM matters WHERE title LIKE '%AutoTest%' OR title LIKE '%fasdfads%' OR title LIKE '%E2E Auto Collision%'");
  const [active] = await sequelize.query("SELECT id, title, stage, case_type FROM matters WHERE case_type = 'PERSONAL_INJURY' AND stage != 'CLOSED'");
  console.log('Active PI matters count:', active.length);
  console.log(active);
  process.exit();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

