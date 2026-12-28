import { Injectable, OnModuleInit } from '@nestjs/common';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AppLoggerService } from '@workspace/logger';

@Injectable()
export class FirebaseService implements OnModuleInit {
  constructor(private readonly logger: AppLoggerService) {}

  onModuleInit() {
    if (getApps().length > 0) return;

    const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (saPath) {
      const resolved = path.isAbsolute(saPath) ? saPath : path.resolve(process.cwd(), saPath);
      if (fs.existsSync(resolved)) {
        const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));
        initializeApp({ credential: cert(serviceAccount) });
        this.logger.log('Firebase Admin initialized from service account file', 'FirebaseService');
        return;
      }
    }

    if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
      });
      this.logger.log('Firebase Admin initialized from environment credentials', 'FirebaseService');
      return;
    }

    this.logger.warn('Firebase Admin credentials not configured; Google Sign-In disabled', 'FirebaseService');
  }
}
