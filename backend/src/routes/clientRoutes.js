import { Router } from 'express';
import {
  getClients,
  getClientById,
  createClient,
  updateClient,
  deleteClient,
} from '../controllers/clientController.js';
import { requireAuth, requireStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.route('/')
  .get(getClients)
  .post(requireStaff, createClient);

router.route('/:id')
  .get(getClientById)
  .put(updateClient)
  .delete(requireStaff, deleteClient);

export default router;
