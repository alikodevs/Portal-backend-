import { Router } from 'express';
import {
  getThreads,
  getThreadById,
  createThread,
  sendMessage,
  getMessagesByThread,
  markThreadRead,
  uploadMessageAttachment,
  downloadMessageAttachment,
} from '../controllers/messageController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import upload from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/attachments', upload.single('file'), uploadMessageAttachment);
router.get('/attachments/:tenantFolder/:fileName', downloadMessageAttachment);

// Thread-centric routes
router.route('/threads').get(getThreads).post(createThread);
router.route('/threads/:id').get(getThreadById);
router.patch('/threads/:id/read', markThreadRead);
router.route('/threads/:threadId/messages').post(sendMessage);

// Direct message endpoints matching messageService
router.route('/').post(sendMessage);
router.route('/:threadId').get(getMessagesByThread);

export default router;
