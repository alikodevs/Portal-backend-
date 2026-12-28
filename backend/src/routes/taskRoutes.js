import { Router } from 'express';
import {
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  completeClientTask,
  deleteTask,
} from '../controllers/taskController.js';
import { requireAuth, requireStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.route('/')
  .get(getTasks)
  .post(requireStaff, createTask);

router.patch('/:id/complete', completeClientTask);

router.route('/:id')
  .get(getTaskById)
  .put(requireStaff, updateTask)
  .delete(requireStaff, deleteTask);

export default router;
