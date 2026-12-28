import { sequelize } from '../backend/src/config/database.js';

async function main() {
  await sequelize.query("UPDATE matters SET stage = 'CLOSED' WHERE id = 'fd56acfb-b739-4010-bbb7-cb8129fd2a5c'");
  const [active] = await sequelize.query("SELECT id, title, stage, case_type FROM matters WHERE case_type = 'PERSONAL_INJURY' AND stage != 'CLOSED'");
  console.log('Active PI matters count:', active.length);
  console.log(active);
  process.exit();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

