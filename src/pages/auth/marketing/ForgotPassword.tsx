import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout, { CardHeader } from "./AuthLayout";
import { Button, Field, Notice, inputCls } from "@/components/marketing/ui";
import { friendlyAuthError, requestResetCode, resetPassword, verifyResetCode, type Portal } from "@/lib/marketing/auth";
import { isEmail } from "@/lib/marketing/leads";
import { PATHS, portalAuthPath } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

/** Code-based reset, as the backend expects: email → 6-digit code → new password. */
export default function ForgotPassword() {
  useSeo("Reset your password · Practice Portal");
  const [params] = useSearchParams();
  const portal: Portal = params.get("tab") === "client" ? "client" : "firm";
  const signIn = portalAuthPath(PATHS.signIn, portal, params.get("tenant"));
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearInterval(t);
  }, [wait]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (!isEmail(email)) { setError("Enter the email you sign in with."); return; }
    setBusy(true); setError("");
    try {
      const r = await requestResetCode(email, portal);
      setInfo(r?.message || `If ${email} has an account, we've sent a 6-digit code to it.`);
      setStep("code"); setWait(30);
    } catch (err) { setError(friendlyAuthError(err)); } finally { setBusy(false); }
  }

  function useExistingCode() {
    if (!isEmail(email)) { setError("Enter the email that received the code."); return; }
    setError("");
    setStep("code");
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { setError("Enter the 6-digit code from the email."); return; }
    if (pw.length < 8) { setError("Use at least 8 characters for your new password."); return; }
    if (pw !== pw2) { setError("The two passwords don't match."); return; }
    setBusy(true); setError("");
    try {
      await verifyResetCode(email, code);
      await resetPassword(email, code, pw);
      setStep("done");
    } catch (err) { setError(friendlyAuthError(err)); } finally { setBusy(false); }
  }

  return (
    <AuthLayout side="Locked out? It happens." sideText="We'll email you a code to set a new password."
      topRight={<>Remembered it? <Link to={signIn} className="font-extrabold hover:underline">Sign in</Link></>}>
      {step === "done" ? (
        <div role="status">
          <CardHeader title="Password updated" sub="Sign in with your new password." />
          <Link to={signIn} className="pp-cta-bg inline-flex w-full justify-center rounded-[14px] px-6 py-[15px] font-bold text-white">Go to sign in</Link>
        </div>
      ) : step === "email" ? (
        <form onSubmit={send} noValidate>
          <CardHeader title="Reset your password" sub="Enter the email you sign in with." />
          {error && <Notice>{error}</Notice>}
          <Field label="Email" htmlFor="e"><input id="e" type="email" autoComplete="email" className={inputCls()} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Email me a code"}</Button>
          <button type="button" className="mt-4 w-full text-center text-sm font-bold text-pp-flame hover:underline" disabled={busy} onClick={useExistingCode}>
            I already have a code
          </button>
        </form>
      ) : (
        <form onSubmit={reset} noValidate>
          <CardHeader title="Enter your code" sub={`Sent to ${email}.`} />
          {info && !error && <Notice tone="ok">{info}</Notice>}
          {error && <Notice>{error}</Notice>}
          <Field label="6-digit code" htmlFor="c"><input id="c" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${inputCls()} tracking-[.4em]`} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></Field>
          <Field label="New password" htmlFor="p" hint="At least 8 characters."><input id="p" type="password" autoComplete="new-password" className={inputCls()} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label="Confirm new password" htmlFor="p2"><input id="p2" type="password" autoComplete="new-password" className={inputCls()} value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Set new password"}</Button>
          <button type="button" className="mt-4 w-full text-center text-[13.5px] font-bold text-pp-flame disabled:text-pp-sub" disabled={wait > 0 || busy} onClick={() => send()}>
            {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
