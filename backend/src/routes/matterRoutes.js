import { Router } from 'express';
import {
  getMatters,
  getMatterById,
  createMatter,
  updateMatter,
  deleteMatter,
  createCaseAssignment,
  deleteCaseAssignment,
} from '../controllers/matterController.js';
import { requireAuth, requireStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.route('/')
  .get(getMatters)
  .post(requireStaff, createMatter);

router.post('/assignments', requireStaff, createCaseAssignment);
router.delete('/assignments/:id', requireStaff, deleteCaseAssignment);

router.route('/:id')
  .get(getMatterById)
  .put(requireStaff, updateMatter)
  .delete(requireStaff, deleteMatter);

export default router;
