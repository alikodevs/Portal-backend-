import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "@/lib/platform/api";
import { Button, Field, Input } from "@/components/platform/ui";
import { AuthFrame } from "./Login";

export default function SalesRegister() {
  const [form, setForm] = useState({ full_name: "", email: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (form.password !== form.confirm) { setError("Passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      await api("/public/sales/register", { audience: "public", method: "POST", body: { full_name: form.full_name, email: form.email, password: form.password } });
      setDone(true);
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  }
  if (done) return <AuthFrame title="Application received" sub="An administrator will review your application before you can sign in.">
    <p className="text-sm leading-6 text-sub">If approved, you can use this email and password on the platform sign-in page.</p>
    <Link to="/platform/login" className="mt-5 block text-center font-semibold text-flame hover:underline">Return to sign in</Link>
  </AuthFrame>;
  return <AuthFrame title="Become a sales partner" sub="Apply to refer firms and earn commissions. Access starts after administrator approval.">
    {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Full name" htmlFor="sales-name"><Input id="sales-name" required value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} /></Field>
      <Field label="Email" htmlFor="sales-email"><Input id="sales-email" type="email" required autoComplete="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
      <Field label="Password" htmlFor="sales-password" hint="At least 10 characters."><Input id="sales-password" type="password" required minLength={10} autoComplete="new-password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></Field>
      <Field label="Confirm password" htmlFor="sales-confirm"><Input id="sales-confirm" type="password" required autoComplete="new-password" value={form.confirm} onChange={e => setForm({ ...form, confirm: e.target.value })} /></Field>
      <Button type="submit" className="h-11 w-full" loading={busy}>Submit application</Button>
      <p className="text-center text-[13px] text-sub"><Link to="/platform/login" className="font-semibold text-flame hover:underline">Back to sign in</Link></p>
    </form>
  </AuthFrame>;
}
