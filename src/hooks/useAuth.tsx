import { useAuthStore } from "@/stores/authStore";

export type { User } from "@/stores/authStore";
export { AuthProvider } from "@/features/auth/ui/AuthProvider";

export function useAuth() {
  const { user, loading, status, isStaff, isClient, signIn, signUp, signInWithGoogle, signOut, token, initAuth } = useAuthStore();
  const session = user && token ? { user, access_token: token } : null;
  return { user, session, loading, status, isStaff, isClient, signIn, signUp, signInWithGoogle, signOut, retryRoles: initAuth };
}

export default useAuth;
