import dotenv from 'dotenv';
import { sequelize, ensureDatabaseExists } from '../src/config/database.js';
import '../src/models/index.js';
import { runDueDateInvoiceCheck } from '../src/services/invoiceSchedulerService.js';

dotenv.config();

async function main() {
  try {
    await ensureDatabaseExists();
    await sequelize.authenticate();
    const summary = await runDueDateInvoiceCheck();
    console.log('[InvoiceCron CLI] Summary:', JSON.stringify(summary, null, 2));
    await sequelize.close();
    process.exit(0);
  } catch (err) {
    console.error('[InvoiceCron CLI] Failed:', err);
    process.exit(1);
  }
}

main();

