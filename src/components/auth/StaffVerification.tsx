import { useEffect, useState } from "react";
import { ShieldCheck, Loader2, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props { onVerified: () => void; onSignOut: () => void }

export default function StaffVerification({ onVerified, onSignOut }: Props) {
  const [factorId, setFactorId] = useState<string>();
  const [qrCode, setQrCode] = useState<string>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadFactors() {
    setLoading(true);
    setError("");
    const result = await supabase.auth.mfa.listFactors();
    if (result.error) setError("We couldn’t check your authenticator. Please try again.");
    else setFactorId(result.data.totp.find(f => f.status === "verified")?.id);
    setLoading(false);
  }
  useEffect(() => { void loadFactors(); }, []);

  async function enroll() {
    setBusy(true);
    setError("");
    try {
      const factors = await supabase.auth.mfa.listFactors();
      if (factors.error) throw factors.error;
      for (const factor of factors.data.all.filter(f => f.factor_type === "totp" && f.status === "unverified")) {
        const removed = await supabase.auth.mfa.unenroll({ factorId: factor.id });
        if (removed.error) throw removed.error;
      }
      const result = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Legal Suite authenticator", issuer: "Serawit Legal Suite" });
      if (result.error) throw result.error;
      setFactorId(result.data.id);
      setQrCode(result.data.totp.qr_code);
    } catch {
      setError("Authenticator setup is unavailable. Please try again.");
    } finally { setBusy(false); }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    if (!factorId || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError("");
    const result = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (result.error) {
      setCode("");
      setError("That code could not be verified. Enter the current code from your authenticator.");
      return;
    }
    setQrCode(undefined);
    setCode("");
    onVerified();
  }

  return <main className="min-h-dvh flex items-center justify-center bg-background p-6">
    <section className="w-full max-w-md space-y-6">
      <ShieldCheck className="h-10 w-10 text-primary" />
      <div className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">Serawit Legal Suite · Staff access</p>
        <h1 className="font-display text-2xl font-bold">Two-step verification</h1>
        <p className="text-muted-foreground">An authenticator code is required to open your firm dashboard.</p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {loading ? <Loader2 aria-label="Checking authenticator" className="h-6 w-6 animate-spin" /> : !factorId ?
        <Button disabled={busy} onClick={enroll}>{busy ? "Setting up…" : "Set up authenticator"}</Button> :
        <form onSubmit={verify} className="space-y-4">
          {qrCode && <div className="space-y-3">
            <p className="text-sm">Scan this code with your authenticator app, then enter its six-digit code.</p>
            <img src={qrCode} alt="Authenticator setup QR code" className="h-52 w-52" />
          </div>}
          <div className="space-y-2">
            <Label htmlFor="verification-code">Authenticator code</Label>
            <Input id="verification-code" inputMode="numeric" autoComplete="one-time-code" value={code}
              maxLength={6} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} />
          </div>
          <Button type="submit" disabled={busy || code.length !== 6} className="w-full">{busy ? "Verifying…" : "Verify and continue"}</Button>
        </form>}
      {error && !factorId && <Button variant="outline" onClick={loadFactors} disabled={loading}>Try again</Button>}
      <Button variant="ghost" onClick={onSignOut}><LogOut className="mr-2 h-4 w-4" />Sign out</Button>
    </section>
  </main>;
}