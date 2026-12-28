import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

export default function AcceptStaffInvitation() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, retryRoles } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const invitationId = params.get("invite") ?? "";
  async function accept() {
    if (!/^[0-9a-f-]{36}$/i.test(invitationId)) { setError("This invitation link is invalid."); return; }
    setBusy(true);
    const result = await supabase.rpc("accept_staff_invitation", { _invitation_id: invitationId });
    setBusy(false);
    if (result.error) { setError("This invitation is expired, already used, or belongs to a different email. Contact your firm administrator."); return; }
    retryRoles();
    navigate("/app", { replace: true });
  }
  return <main className="min-h-dvh flex items-center justify-center bg-background p-6">
    <section className="max-w-md space-y-5">
      <ShieldCheck className="h-10 w-10 text-primary" />
      <h1 className="font-display text-2xl font-bold">Join your legal team</h1>
      <p className="text-muted-foreground">Sign in with the verified email your firm invited. Two-step verification is required before opening staff records.</p>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {user ? <Button disabled={busy} onClick={accept}>{busy ? "Accepting…" : "Accept invitation"}</Button> :
        <Button asChild><Link to="/firm-login">Sign in first</Link></Button>}
    </section>
  </main>;
}