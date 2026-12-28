import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthLayout, { CardHeader } from "./AuthLayout";
import { Button, Field, Notice, inputCls } from "@/components/marketing/ui";
import { friendlyAuthError, registerClient } from "@/lib/marketing/auth";
import { isEmail } from "@/lib/marketing/leads";
import { PATHS, goToApp } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

/** Client self-registration, matching what the deployed app's login screen already allows. */
export default function CreateAccount() {
  useSeo("Create your client account · Practice Portal", "Create a client account to follow your case, send documents and message your attorney.");
  const [f, setF] = useState({ name: "", email: "", password: "", agree: false });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const errs = {
    name: f.name.trim() ? "" : "Enter your full name.",
    email: isEmail(f.email) ? "" : "Enter your email address.",
    password: f.password.length >= 8 ? "" : "Use at least 8 characters.",
    agree: f.agree ? "" : "Agree to the terms to continue.",
  };
  const ok = Object.values(errs).every((e) => !e);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!ok) return;
    setBusy(true);
    setError("");
    try { goToApp(await registerClient(f.name, f.email, f.password)); } catch (err) { setError(friendlyAuthError(err)); setBusy(false); }
  }
  return (
    <AuthLayout side="Your case, in one place." sideText="See your next step, send documents and message your attorney."
      topRight={<>Already have an account? <Link to={`${PATHS.signIn}?tab=client`} className="font-extrabold hover:underline">Sign in</Link></>}>
      <CardHeader title="Create your client account" sub="For clients of a law firm that uses Practice Portal." />
      {error && <Notice>{error}</Notice>}
      <form onSubmit={submit} noValidate>
        <Field label="Full name" htmlFor="n" error={touched ? errs.name : ""}><input id="n" autoComplete="name" className={inputCls(touched && !!errs.name)} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email" htmlFor="e" error={touched ? errs.email : ""}><input id="e" type="email" autoComplete="email" className={inputCls(touched && !!errs.email)} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Create a password" htmlFor="p" error={touched ? errs.password : ""} hint="At least 8 characters."><input id="p" type="password" autoComplete="new-password" className={inputCls(touched && !!errs.password)} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <label className="mb-1 flex items-start gap-2.5 text-[13.5px] text-pp-sub">
          <input type="checkbox" className="mt-0.5 h-[18px] w-[18px] accent-[#F36302]" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />
          <span>I agree to the <Link to={PATHS.terms} className="font-bold text-pp-ink underline">Terms of service</Link> and <Link to={PATHS.privacy} className="font-bold text-pp-ink underline">Privacy policy</Link>.</span>
        </label>
        {touched && errs.agree && <p role="alert" className="mb-2 text-[13px] text-rose-600">{errs.agree}</p>}
        <Button type="submit" className="mt-4 w-full" disabled={busy}>{busy ? "Creating your account…" : "Create account"}</Button>
      </form>
    </AuthLayout>
  );
}
