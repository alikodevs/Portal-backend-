import { Router } from 'express';
import { getAuditLogs, createAuditLog } from '../controllers/auditLogController.js';
import { requireStaff, requirePermission } from '../middleware/authMiddleware.js';

const router = Router();

router.route('/')
  .get(requirePermission('view_audit_logs'), getAuditLogs)
  .post(requireStaff, createAuditLog);

export default router;
