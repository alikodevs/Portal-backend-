import { Router } from 'express';
import {
  getIntakeResponses,
  saveIntakeResponse,
  getInjuryDetailsByMatter,
  upsertInjuryDetails,
  submitPublicIntake,
} from '../controllers/intakeController.js';

const router = Router();

// Public intake endpoint (public booking & contact form)
router.post('/public', submitPublicIntake);

// Intake responses
router.route('/').get(getIntakeResponses).post(saveIntakeResponse);

// Personal Injury details
router
  .route('/injury/:matterId')
  .get(getInjuryDetailsByMatter)
  .post(upsertInjuryDetails)
  .put(upsertInjuryDetails);

export default router;
