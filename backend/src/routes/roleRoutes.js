import { Router } from 'express';
import { getRoles, createRole, updateRole, deleteRole } from '../controllers/roleController.js';
import { requireStaff, requirePermission } from '../middleware/authMiddleware.js';

const router = Router();

router.route('/')
  .get(requireStaff, getRoles)
  .post(requirePermission('manage_team'), createRole);

router.route('/:id')
  .put(requirePermission('manage_team'), updateRole)
  .delete(requirePermission('manage_team'), deleteRole);

export default router;
