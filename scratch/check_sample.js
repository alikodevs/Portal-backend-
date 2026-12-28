import { sequelize } from '../backend/src/config/database.js';

async function main() {
  const [clients] = await sequelize.query("SELECT id, full_name, email FROM clients LIMIT 10");
  console.log("Clients sample:", clients);
  process.exit();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

