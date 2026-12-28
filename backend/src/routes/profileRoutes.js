import { Router } from 'express';
import {
  getProfiles,
  getProfileById,
  createProfile,
  updateProfile,
} from '../controllers/profileController.js';

const router = Router();

router.route('/').get(getProfiles).post(createProfile);
router.route('/:id').get(getProfileById).put(updateProfile);

export default router;
