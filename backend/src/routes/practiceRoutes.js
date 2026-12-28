import { Router } from 'express';
import {
  getPracticeConfiguration,
  updatePracticeArea,
  createMatterType,
  updateMatterType,
  createStageTemplate,
  updateStageTemplate,
  deleteStageTemplate,
} from '../controllers/practiceController.js';

const router = Router();

router.get('/configuration', getPracticeConfiguration);
router.patch('/areas/:id', updatePracticeArea);
router.post('/matter-types', createMatterType);
router.patch('/matter-types/:id', updateMatterType);
router.post('/stages', createStageTemplate);
router.patch('/stages/:id', updateStageTemplate);
router.delete('/stages/:id', deleteStageTemplate);

export default router;

