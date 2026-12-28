import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from 'firebase/auth';
import authService from '@/services/authService';

let cachedApp: FirebaseApp | null = null;

export async function getFirebaseApp(): Promise<FirebaseApp> {
  if (cachedApp) return cachedApp;
  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  // Prefer explicit Vite env overrides; otherwise auto-load public Firebase config from backend
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || 'entrance-zone';

  let cfg: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId?: string;
    storageBucket?: string;
    messagingSenderId?: string;
  };

  if (envApiKey) {
    cfg = {
      apiKey: envApiKey,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${envProjectId}.firebaseapp.com`,
      projectId: envProjectId,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };
  } else {
    const remote = await authService.getGoogleConfig();
    if (!remote?.configured || !remote?.apiKey) {
      throw new Error('Google Sign-In is not configured on this server.');
    }
    cfg = remote;
  }

  cachedApp = initializeApp(cfg);
  return cachedApp;
}

export async function signInWithGooglePopup(): Promise<{ idToken: string; email: string | null }> {
  const app = await getFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    // Try popup first (works on most desktop browsers)
    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    return { idToken, email: result.user.email };
  } catch (err: any) {
    // If popup is blocked, fall back to redirect flow
    if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/popup-closed-by-browser') {
      await signInWithRedirect(auth, provider);
      // signInWithRedirect navigates away; this line won't execute,
      // but getRedirectResult is handled on page load below.
      throw new Error('Redirecting to Google sign-in...');
    }
    throw err;
  }
}

/**
 * Call on app init to complete a redirect-based Google sign-in if one is pending.
 */
export async function handleGoogleRedirectResult(): Promise<{ idToken: string; email: string | null } | null> {
  const app = await getFirebaseApp();
  const auth = getAuth(app);
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const idToken = await result.user.getIdToken();
  return { idToken, email: result.user.email };
}

