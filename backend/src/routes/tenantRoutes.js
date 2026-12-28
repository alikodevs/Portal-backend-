import { Router } from 'express';
import {
  getCurrentTenant,
  updateCurrentTenant,
  getSmtpConfig,
  updateSmtpConfig,
  testSmtpConfig,
  provisionTenantApi,
  getTenants,
  getTenantById,
  createTenant,
  updateTenant,
  deleteTenant,
} from '../controllers/tenantController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

// Current active tenant (public & portal configuration)
router.route('/current')
  .get(getCurrentTenant)
  .put(updateCurrentTenant);

// SMTP Email Configuration (staff-only)
router.route('/smtp')
  .get(requireAuth, getSmtpConfig)
  .put(requireAuth, updateSmtpConfig);
router.post('/smtp/test', requireAuth, testSmtpConfig);

// Provisioning endpoint
router.post('/provision', provisionTenantApi);

// Standard tenant CRUD
router.route('/')
  .get(getTenants)
  .post(createTenant);

router.route('/:id')
  .get(getTenantById)
  .put(updateTenant)
  .delete(deleteTenant);

export default router;
