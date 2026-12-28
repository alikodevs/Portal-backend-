import { Router } from 'express';
import { 
  getDashboardOverview,
  getDashboardStats, 
  getTodaysAppointments, 
  getRecentActivity 
} from '../controllers/dashboardController.js';

const router = Router();

router.get('/overview', getDashboardOverview);
router.get('/stats', getDashboardStats);
router.get('/todays-appointments', getTodaysAppointments);
router.get('/activity', getRecentActivity);

export default router;
