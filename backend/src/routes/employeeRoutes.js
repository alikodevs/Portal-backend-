import { Router } from 'express';
import {
  getEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  setEmployeeCredentials,
  sendEmployeeCredentials,
  getEmployeeCases,
  assignCasesToEmployee,
} from '../controllers/employeeController.js';
import { requireStaff, requirePermission } from '../middleware/authMiddleware.js';

const router = Router();

router.route('/')
  .get(requireStaff, getEmployees)
  .post(requirePermission('manage_team'), createEmployee);

router.route('/:id')
  .get(requireStaff, getEmployeeById)
  .put(requirePermission('manage_team'), updateEmployee)
  .delete(requirePermission('manage_team'), deleteEmployee);

// Credentials management for staff login
router.post('/:id/credentials', requirePermission('manage_team'), setEmployeeCredentials);
router.post('/:id/send-credentials', requirePermission('manage_team'), sendEmployeeCredentials);

// Caseload management for assigned employee
router.route('/:id/cases')
  .get(requireStaff, getEmployeeCases)
  .post(requirePermission('manage_team'), assignCasesToEmployee);

export default router;
