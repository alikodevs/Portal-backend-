import { Router } from 'express';
import {
  login,
  logout,
  register,
  getMe,
  updateMyProfile,
  uploadMyAvatar,
  getGoogleAuthConfig,
  googleSignIn,
  forgotPassword,
  verifyResetCode,
  resetPassword,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { upload } from '../middleware/uploadMiddleware.js';

const router = Router();

router.post('/login', login);
router.post('/logout', requireAuth, logout);
router.post('/register', register);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-code', verifyResetCode);
router.post('/reset-password', resetPassword);
router.get('/google/config', getGoogleAuthConfig);
router.post('/google', googleSignIn);
router.get('/me', requireAuth, getMe);
router.put('/profile', requireAuth, updateMyProfile);
router.post('/avatar', requireAuth, upload.single('file'), uploadMyAvatar);

export default router;
