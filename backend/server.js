import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();

import app from './src/app.js';
import { sequelize, ensureDatabaseExists } from './src/config/database.js';
import ensureClientSyncSchema from './src/config/schemaSync.js';
import './src/models/index.js'; // Ensure models & associations are registered
import { ensurePlatformSeeded } from './src/config/platformSeed.js';
import { startInvoiceDueScheduler } from './src/services/invoiceSchedulerService.js';
import { startAppointmentReminderScheduler } from './src/services/appointmentSchedulerService.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // 1. Start Express server immediately so Passenger / proxy can handle requests & CORS preflight
    const server = app.listen(PORT, () => {
      try {
        const tmpDir = path.join(__dirname, 'tmp');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
        fs.writeFileSync(path.join(tmpDir, 'app_running.log'), `[${new Date().toISOString()}] Server running on port/socket: ${PORT}\n`);
      } catch (e) {}
      console.log(`[Server] Express running at http://localhost:${PORT}`);
      console.log(`[Server] API Health endpoint: http://localhost:${PORT}/api/health`);
    });

    // 2. Initialize database & sync schema in background
    (async () => {
      try {
        console.log('[Server] Connecting to MySQL...');
        await ensureDatabaseExists();
        await sequelize.authenticate();
        await ensureClientSyncSchema();
        await ensurePlatformSeeded();
        console.log('[Database] MySQL connection established and schema synchronized.');

        // Auto-seed initial tenant & demo data on fresh/empty database (disable with AUTO_SEED_DEMO=false)
        if (process.env.AUTO_SEED_DEMO !== 'false') {
          const { Tenant, Client } = await import('./src/models/index.js');
          const [tenantCount, clientCount] = await Promise.all([Tenant.count(), Client.count()]);
          if (tenantCount === 0 && clientCount === 0) {
            console.log('[Server] Empty database detected on startup — running initial seed...');
            const { runSeed } = await import('./scripts/seed.js');
            await runSeed();
          }
        }
      } catch (dbErr) {
        console.error('[Database Startup Error] Failed to connect to MySQL:', dbErr.message);
      }
    })();

    // 3. Start automated cron jobs (invoices + 24h consultation reminders)
    const stopInvoiceScheduler = startInvoiceDueScheduler();
    const stopApptScheduler = startAppointmentReminderScheduler();

    // Graceful shutdown handling
    const shutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Closing server and database pool...`);
      stopInvoiceScheduler();
      stopApptScheduler();
      server.close(async () => {
        try {
          await sequelize.close();
          console.log('[Database] Connection closed.');
          process.exit(0);
        } catch (err) {
          console.error('[Database Error during shutdown]', err);
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('[Server Error] Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
