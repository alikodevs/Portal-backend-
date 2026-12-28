import { api, ApiError } from "./api";
import { APP_HOME } from "./routes";
import { persistPortalSession, portalForUser } from "@/lib/portalSession";

export type Portal = "client" | "firm";

export type SessionUser = {
  id?: string;
  email?: string;
  full_name?: string;
  user_type?: string;
  role?: string;
  tenant_id?: string;
};

type AuthResponse = { token: string; user: SessionUser };

export const isClientUser = (u: SessionUser) => portalForUser(u) === "client";
export const homeFor = (u: SessionUser) => (isClientUser(u) ? APP_HOME.client : APP_HOME.firm);

function storeSession(r: AuthResponse) {
  persistPortalSession(r.token, r.user);
}

function assertAuth(r: unknown): AuthResponse {
  const a = r as Partial<AuthResponse> | null;
  if (!a?.token || !a.user) throw new ApiError("Sign-in didn't complete. Try again.", 500, r);
  return a as AuthResponse;
}

/** Returns where the user should go next. A full page load hands over to the existing app. */
export async function signIn(email: string, password: string): Promise<string> {
  const r = assertAuth(await api("/auth/login", { method: "POST", body: { email: email.trim(), password } }));
  storeSession(r);
  return homeFor(r.user);
}

/** Client self-registration, exactly as the deployed app does it. */
export async function registerClient(fullName: string, email: string, password: string): Promise<string> {
  const r = assertAuth(await api("/auth/register", {
    method: "POST",
    body: { email: email.trim(), password, full_name: fullName.trim() },
  }));
  storeSession(r);
  return homeFor(r.user);
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};
export const googleEnabled = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

/** Google sign-in: Firebase popup for an ID token, then the backend's /auth/google. Firebase loads only on click. */
export async function signInWithGoogle(portal: Portal): Promise<string> {
  if (!googleEnabled) throw new ApiError("Google sign-in isn't available. Use your email and password.", 0, null);
  const [{ initializeApp, getApps }, { getAuth, GoogleAuthProvider, signInWithPopup }] = await Promise.all([import("firebase/app"), import("firebase/auth")]);
  const app = getApps()[0] ?? initializeApp(firebaseConfig);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(getAuth(app), provider);
  const idToken = await cred.user.getIdToken();
  const r = assertAuth(await api("/auth/google", { method: "POST", body: { idToken, portal: portal === "firm" ? "staff" : "client" } }));
  storeSession(r);
  return homeFor(r.user);
}

export const userType = (p: Portal) => (p === "firm" ? "staff" : "client");

export const requestResetCode = (email: string, portal: Portal) =>
  api<{ message?: string }>("/auth/forgot-password", { method: "POST", body: { email: email.trim(), user_type: userType(portal) } });

export const verifyResetCode = (email: string, code: string) =>
  api("/auth/verify-reset-code", { method: "POST", body: { email: email.trim(), code: code.trim() } });

export const resetPassword = (email: string, code: string, newPassword: string) =>
  api("/auth/reset-password", { method: "POST", body: { email: email.trim(), code: code.trim(), new_password: newPassword } });

export function friendlyAuthError(e: unknown): string {
  const err = e as { status?: number; message?: string; code?: string };
  const m = (err?.message ?? "").toLowerCase();
  if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") return "Google sign-in was closed before it finished.";
  if (err?.code === "auth/popup-blocked") return "Your browser blocked the Google window. Allow pop-ups for this site and try again.";
  if (err?.status === 401 || m.includes("invalid") || m.includes("incorrect")) return "That email and password don't match. Try again or reset your password.";
  if (err?.status === 429 || m.includes("too many")) return "Too many tries. Wait 15 minutes, or reset your password.";
  if (err?.status && err.status >= 500) return "The sign-in service is temporarily unavailable. Please start the backend services and try again.";
  if (err?.status === 0 || m.includes("reach") || m.includes("network")) return "The sign-in service could not be reached. Check that the backend is running and try again.";
  if (m.includes("already") && m.includes("exist")) return "An account with this email already exists. Sign in instead.";
  if (m.includes("code")) return "That code is wrong or has expired. Request a new one.";
  return err?.message || "Something went wrong. Try again.";
}
