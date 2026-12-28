import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import apiRouter from './routes/index.js';
import tenantMiddleware from './middleware/tenantMiddleware.js';
import authMiddleware from './middleware/authMiddleware.js';
import errorHandler from './middleware/errorHandler.js';
import { handleStripeWebhook } from './controllers/stripeController.js';
import { UPLOADS_ROOT } from './middleware/uploadMiddleware.js';
import { createPlatformRouter } from './routes/platformRoutes.js';
import { platformWebhooksRouter } from './routes/platformWebhookRoutes.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Trust cPanel Apache/Nginx reverse proxy headers (X-Forwarded-Proto, X-Forwarded-For)
app.set('trust proxy', 1);

// Security and utility middleware (CSP disabled so Stripe.js, Firebase Auth popup, and Jitsi iframes work cleanly)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://practiceportal.alikohub.com',
  'http://practiceportal.alikohub.com',
  'https://www.practiceportal.alikohub.com',
  'https://admin.practiceportal.alikohub.com',
  'http://admin.practiceportal.alikohub.com',
  'https://serawitlaw.alikohub.com',
  'http://serawitlaw.alikohub.com',
  'https://www.serawitlaw.alikohub.com',
  'https://serawitlawbackend.alikohub.com',
  'http://serawitlawbackend.alikohub.com',
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:5173',
  'http://localhost:5174',
];

const envOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : [];

const allowAll = envOrigins.includes('*');
const allowedOriginSet = new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]);

const isAllowedOrigin = (origin) => {
  if (!origin || allowAll) return true;
  if (allowedOriginSet.has(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.hostname.endsWith('alikohub.com') || url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      return true;
    }
  } catch (e) {}
  return false;
};

// Universal CORS & Preflight handling
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      req.headers['access-control-request-headers'] ||
        'Content-Type, Authorization, X-PP-Admin, X-Tenant-Id, X-Tenant-Slug, x-tenant-id, x-tenant-slug, Stripe-Signature, Accept, Origin, X-Requested-With'
    );
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-PP-Admin',
    'x-pp-admin',
    'X-Tenant-Id',
    'X-Tenant-Slug',
    'x-tenant-id',
    'x-tenant-slug',
    'Stripe-Signature',
    'Accept',
    'Origin',
    'X-Requested-With',
  ],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(morgan(process.env.NODE_ENV === 'development' ? 'dev' : 'combined'));

// Stripe webhooks require raw body for signature verification before express.json()
app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }), handleStripeWebhook);
app.use('/api/platform/webhooks', platformWebhooksRouter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Static serving of uploaded files (/uploads and /api/uploads)
app.use('/uploads', express.static(UPLOADS_ROOT));
app.use('/api/uploads', express.static(UPLOADS_ROOT));

// SaaS Platform API (public marketing CMS/leads + admin dashboard; uses cookie + X-PP-Admin)
app.use('/api/platform', createPlatformRouter());

// Tenant & Auth resolution
app.use(tenantMiddleware);
app.use(authMiddleware);

// Mount API routes
app.use('/api', apiRouter);

// API 404 Handler (keep JSON errors scoped to /api/*)
app.all('/api/*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} not found`,
  });
});

// Locate optional built frontend SPA if deployed single-origin under backend/public or ../dist
const frontendCandidates = [
  path.resolve(__dirname, '../public'),
  path.resolve(__dirname, '../../dist'),
];
const frontendDir = frontendCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (frontendDir && process.env.SERVE_FRONTEND !== 'false') {
  app.use(express.static(frontendDir, { maxAge: '7d', index: false }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.json({
      name: 'SerawitLaw Backend API',
      version: '1.0.0',
      frontendUrl: 'https://serawitlaw.alikohub.com',
      documentation: '/api/health',
    });
  });

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Endpoint ${req.method} ${req.originalUrl} not found`,
    });
  });
}

// Global Error Handler
app.use(errorHandler);

export default app;
