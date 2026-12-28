import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/platform/api";
import { Button, Field, Input } from "@/components/platform/ui";
import { AuthFrame } from "./Login";

export default function AcceptInvite() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const nav = useNavigate();
  const qc = useQueryClient();
  const invite = useQuery({ queryKey: ["invite", token], queryFn: () => api<{ email: string; name: string }>(`/auth/invite/${encodeURIComponent(token)}`), retry: false, enabled: Boolean(token) });
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw !== pw2) { setError("The two passwords don't match."); return; }
    setBusy(true); setError("");
    try {
      await api("/auth/accept-invite", { method: "POST", body: { token, email: invite.data?.email, name: name || invite.data?.name, password: pw } });
      qc.clear();
      nav("/platform", { replace: true });
    } catch (err) { setError((err as ApiError).message); setBusy(false); }
  }

  if (!token || invite.isError) {
    return <AuthFrame title="Invitation not found" sub={(invite.error as Error)?.message ?? "This link is missing its code. Open the link from your invitation email again."}><Link to="/platform/login" className="font-semibold text-flame">Go to sign in</Link></AuthFrame>;
  }
  return (
    <AuthFrame title="Join the admin team" sub={invite.data ? `Set a password for ${invite.data.email}.` : "Checking your invitation…"}>
      {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Your name" htmlFor="n"><Input id="n" autoComplete="name" defaultValue={invite.data?.name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Password" htmlFor="p" hint="At least 12 characters, with letters and a number."><Input id="p" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        <Field label="Confirm password" htmlFor="p2"><Input id="p2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
        <Button type="submit" className="h-11 w-full" loading={busy} disabled={!invite.data}>Set password and continue</Button>
      </form>
    </AuthFrame>
  );
}
