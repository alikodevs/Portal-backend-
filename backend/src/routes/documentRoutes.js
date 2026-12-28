import { Router } from 'express';
import {
  getDocuments,
  getDocumentById,
  createDocument,
  uploadDocument,
  downloadDocument,
  updateDocument,
  deleteDocument,
} from '../controllers/documentController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import upload from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/upload', upload.single('file'), uploadDocument);
router.get('/:id/download', downloadDocument);

router.route('/')
  .get(getDocuments)
  .post(createDocument);

router.route('/:id')
  .get(getDocumentById)
  .put(updateDocument)
  .delete(deleteDocument);

export default router;
