import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SA_PATH = path.resolve(__dirname, '../config/firebase-service-account.json');
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedWebConfig = null;
let serviceAccountCache = null;
let certCache = { certs: null, expiresAt: 0 };

function loadServiceAccount() {
  if (serviceAccountCache) return serviceAccountCache;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    serviceAccountCache = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
    return serviceAccountCache;
  }

  const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
    ? path.resolve(process.cwd(), process.env.FIREBASE_SERVICE_ACCOUNT_PATH)
    : DEFAULT_SA_PATH;

  if (fs.existsSync(saPath)) {
    serviceAccountCache = JSON.parse(fs.readFileSync(saPath, 'utf8'));
    return serviceAccountCache;
  }

  if (saPath !== DEFAULT_SA_PATH && fs.existsSync(DEFAULT_SA_PATH)) {
    serviceAccountCache = JSON.parse(fs.readFileSync(DEFAULT_SA_PATH, 'utf8'));
    return serviceAccountCache;
  }

  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
    serviceAccountCache = {
      type: 'service_account',
      project_id: process.env.FIREBASE_PROJECT_ID,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      private_key: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
    return serviceAccountCache;
  }

  return null;
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64');
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString('base64url');
}

async function fetchGooglePublicCerts() {
  if (certCache.certs && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (HTTP ${res.status})`);
  }
  const certs = await res.json();
  const cc = res.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  certCache = {
    certs,
    expiresAt: Date.now() + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

export function isFirebaseAdminConfigured() {
  return Boolean(loadServiceAccount() || process.env.FIREBASE_PROJECT_ID);
}

/**
 * Verifies a Firebase ID Token signed by project `entrance-zone` using Google's official X.509 certs & Node crypto.
 * Requires zero native/postinstall dependencies (cPanel CloudLinux safe).
 */
export async function verifyFirebaseIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid Firebase ID token algorithm or missing key ID');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Firebase ID token signing key not recognized');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!validSig) {
    throw new Error('Invalid Firebase ID token signature');
  }

  const sa = loadServiceAccount();
  const projectId = process.env.FIREBASE_PROJECT_ID || sa?.project_id || 'entrance-zone';
  const nowSec = Math.floor(Date.now() / 1000);

  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Firebase ID token issued in the future');
  }
  if (payload.aud !== projectId) {
    throw new Error(`Firebase ID token audience mismatch (expected ${projectId})`);
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Firebase ID token missing subject uid');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || payload.email?.split('@')[0] || 'Google User',
    picture: payload.picture || null,
    provider: payload.firebase?.sign_in_provider || 'google.com',
  };
}

/**
 * Mints a Google OAuth2 access token from the service account via pure Node.js crypto (no external deps)
 */
export async function getServiceAccountAccessToken(
  scope = 'https://www.googleapis.com/auth/firebase.readonly https://www.googleapis.com/auth/cloud-platform'
) {
  const sa = loadServiceAccount();
  if (!sa?.client_email || !sa?.private_key) {
    throw new Error('Service account email or private_key missing');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope,
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  signer.end();
  const signature = signer.sign(sa.private_key).toString('base64url');
  const assertion = `${header}.${claim}.${signature}`;

  const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const json = await res.json();
  if (!res.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || 'Failed to obtain service account token');
  }
  return json.access_token;
}

/**
 * Resolves public Firebase Web SDK configuration (explicit .env overrides or automatic discovery via service account)
 */
export async function getFirebaseWebConfig() {
  const sa = loadServiceAccount();
  const projectId = process.env.FIREBASE_PROJECT_ID || sa?.project_id || 'entrance-zone';

  const envApiKey = process.env.FIREBASE_WEB_API_KEY || process.env.VITE_FIREBASE_API_KEY || '';
  if (envApiKey) {
    return {
      configured: true,
      projectId,
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
      apiKey: envApiKey,
      appId: process.env.FIREBASE_APP_ID || undefined,
      googleClientId: process.env.GOOGLE_CLIENT_ID || undefined,
    };
  }

  if (cachedWebConfig) return cachedWebConfig;

  if (sa) {
    try {
      const accessToken = await getServiceAccountAccessToken();
      const listRes = await fetch(
        `https://firebase.googleapis.com/v1beta1/projects/${encodeURIComponent(projectId)}/webApps`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (listRes.ok) {
        const listJson = await listRes.json();
        const firstApp = listJson?.apps?.[0];
        if (firstApp?.appId) {
          const cfgRes = await fetch(
            `https://firebase.googleapis.com/v1beta1/projects/${encodeURIComponent(projectId)}/webApps/${encodeURIComponent(firstApp.appId)}/config`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          if (cfgRes.ok) {
            const cfg = await cfgRes.json();
            if (cfg?.apiKey) {
              cachedWebConfig = {
                configured: true,
                projectId: cfg.projectId || projectId,
                authDomain: cfg.authDomain || `${projectId}.firebaseapp.com`,
                apiKey: cfg.apiKey,
                appId: cfg.appId || firstApp.appId,
                storageBucket: cfg.storageBucket,
                messagingSenderId: cfg.messagingSenderId,
              };
              return cachedWebConfig;
            }
          }
        }
      }
    } catch (err) {
      console.warn('[FirebaseAuth] Auto-discovery of Web App config failed:', err.message);
    }
  }

  return {
    configured: false,
    projectId,
    authDomain: `${projectId}.firebaseapp.com`,
    apiKey: '',
  };
}

export default {
  isFirebaseAdminConfigured,
  verifyFirebaseIdToken,
  getServiceAccountAccessToken,
  getFirebaseWebConfig,
};
