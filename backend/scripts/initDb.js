import dotenv from 'dotenv';
import { sequelize, ensureDatabaseExists } from '../src/config/database.js';
import '../src/models/index.js'; // Import to register all models & relationships

dotenv.config();

async function initDatabase() {
  try {
    console.log('[DB Init] Ensuring database exists in MySQL...');
    await ensureDatabaseExists();

    console.log('[DB Init] Authenticating connection...');
    await sequelize.authenticate();

    console.log('[DB Init] Syncing all Sequelize models with MySQL...');
    // sync({ alter: true }) safely updates tables without dropping existing data
    await sequelize.sync({ alter: true });

    console.log('[DB Init] ✅ Successfully initialized all 20 tables in MySQL!');
    process.exit(0);
  } catch (error) {
    console.error('[DB Init ❌ Error]', error);
    process.exit(1);
  }
}

initDatabase();
