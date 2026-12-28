import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '../model/authStore';
import type { PortalKind } from '@/lib/portalSession';

export function RequirePortal({ portal, children }: { portal: PortalKind; children: ReactNode }) {
  const { user, loading, status, isStaff, isClient, staffVerified, initAuth, signOut } = useAuthStore();
  if (loading) return <p className="p-8" role="status">Checking your session…</p>;
  if (status === 'error' || (portal === 'firm' && isStaff && !staffVerified)) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-6 py-20">
        <h1 className="text-xl font-semibold">Verification required</h1>
        <p>{status === 'error' ? 'We could not verify your session. Check your connection and try again.'
          : 'Staff access requires a second factor verified by the server. Complete verification before retrying, or contact your administrator.'}</p>
        <div className="flex gap-3">
          <Button onClick={() => void initAuth()}>Check again</Button>
          <Button variant="outline" onClick={() => void signOut()}>Sign out</Button>
        </div>
      </main>
    );
  }
  if (!user || !(portal === 'firm' ? isStaff : isClient)) {
    return <Navigate to={portal === 'firm' ? '/sign-in?tab=staff' : '/sign-in?tab=client'} replace />;
  }
  return <>{children}</>;
}
