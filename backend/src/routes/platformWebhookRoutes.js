import express, { Router } from 'express';
import { handleStripeWebhook } from '../controllers/platformWebhookController.js';

export const platformWebhooksRouter = Router();

platformWebhooksRouter.post(
  '/stripe',
  express.raw({ type: 'application/json', limit: '1mb' }),
  handleStripeWebhook
);
