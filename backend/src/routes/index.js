import { Router } from 'express';
import tenantRoutes from './tenantRoutes.js';
import clientRoutes from './clientRoutes.js';
import matterRoutes from './matterRoutes.js';
import leadRoutes from './leadRoutes.js';
import appointmentRoutes from './appointmentRoutes.js';
import invoiceRoutes from './invoiceRoutes.js';
import taskRoutes from './taskRoutes.js';
import documentRoutes from './documentRoutes.js';
import employeeRoutes from './employeeRoutes.js';
import formRoutes from './formRoutes.js';
import paymentRoutes from './paymentRoutes.js';
import messageRoutes from './messageRoutes.js';
import intakeRoutes from './intakeRoutes.js';
import profileRoutes from './profileRoutes.js';
import auditLogRoutes from './auditLogRoutes.js';
import authRoutes from './authRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import practiceRoutes from './practiceRoutes.js';
import roleRoutes from './roleRoutes.js';
import { sequelize } from '../config/database.js';
import notificationRoutes from './notificationRoutes.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const apiRouter = Router();

// Protected seed trigger for environments without terminal access (requires SUPER_ADMIN or SEED_SECRET)
apiRouter.post('/seed', async (req, res, next) => {
  try {
    const seedSecret = process.env.SEED_SECRET;
    const providedSecret = req.headers['x-seed-secret'] || req.body?.secret;
    const hasSecret = Boolean(seedSecret && providedSecret && providedSecret === seedSecret);

    if (!hasSecret) {
      return requireAuth(req, res, async () => {
        if (req.user?.role !== 'SUPER_ADMIN') {
          return res.status(403).json({ success: false, message: 'SUPER_ADMIN role required to run seed' });
        }
        const { runSeed } = await import('../../scripts/seed.js');
        await runSeed();
        return res.json({ success: true, message: 'Database seeded successfully' });
      });
    }

    const { runSeed } = await import('../../scripts/seed.js');
    await runSeed();
    return res.json({ success: true, message: 'Database seeded successfully' });
  } catch (err) {
    next(err);
  }
});

// API Health Check
apiRouter.get('/health', async (req, res) => {
  let dbStatus = 'connected';
  try {
    await sequelize.authenticate();
  } catch (err) {
    dbStatus = `disconnected (${err.message})`;
  }
  res.json({
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    database: dbStatus,
    timestamp: new Date().toISOString(),
    service: 'serawitlaw-backend-api',
  });
});

// Mounted Sub-routers (Dedicated REST Endpoints)
apiRouter.use('/auth', authRoutes);
apiRouter.use('/dashboard', dashboardRoutes);
apiRouter.use('/tenants', tenantRoutes);
apiRouter.use('/profiles', profileRoutes);
apiRouter.use('/clients', clientRoutes);
apiRouter.use('/matters', matterRoutes);
apiRouter.use('/leads', leadRoutes);
apiRouter.use('/appointments', appointmentRoutes);
apiRouter.use('/invoices', invoiceRoutes);
apiRouter.use('/payments', paymentRoutes);
apiRouter.use('/tasks', taskRoutes);
apiRouter.use('/documents', documentRoutes);
apiRouter.use('/employees', employeeRoutes);
apiRouter.use('/messages', messageRoutes);
apiRouter.use('/intakes', intakeRoutes);
apiRouter.use('/audit-logs', auditLogRoutes);
apiRouter.use('/uscis-forms', formRoutes);
apiRouter.use('/practices', practiceRoutes);
apiRouter.use('/roles', roleRoutes);
apiRouter.use('/notifications', notificationRoutes);

export default apiRouter;
