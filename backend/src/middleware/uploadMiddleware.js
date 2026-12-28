import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TENANT_ID } from './tenantMiddleware.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB (matches frontend fileValidation.ts)

const ALLOWED_EXTS = new Set([
  '.pdf',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
  '.gif',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
]);

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
  'application/octet-stream', // fallback for generic browser uploads with valid extension
]);

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const tenantFolder = String(req.tenantId || req.body?.tenant_id || DEFAULT_TENANT_ID).replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );
    const dest = path.join(UPLOADS_ROOT, tenantFolder || 'default');
    fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename: (_req, file, cb) => {
    const safeName = path
      .basename(file.originalname || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();

    const extOk = ext ? ALLOWED_EXTS.has(ext) : false;
    const mimeOk = mime && mime !== 'application/octet-stream' && ALLOWED_MIMES.has(mime);

    if (!extOk && !mimeOk) {
      const err = new Error(
        `Unsupported file type "${ext || mime}". Allowed: PDF, JPG, PNG, WEBP, HEIC, DOC, DOCX, XLS, XLSX, CSV, TXT.`
      );
      err.statusCode = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

export default upload;
