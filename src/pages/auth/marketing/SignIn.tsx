import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Eye, EyeOff, Scale, User } from "lucide-react";
import AuthLayout, { CardHeader } from "./AuthLayout";
import { Button, Field, Notice, cx, inputCls } from "@/components/marketing/ui";
import { homeFor, friendlyAuthError, googleEnabled, signIn, signInWithGoogle, type Portal } from "@/lib/marketing/auth";
import { useAuth } from "@/hooks/useAuth";
import { isEmail } from "@/lib/marketing/leads";
import { PATHS, goToApp, portalAuthPath } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

const GOOGLE = (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
);

const LAST_PORTAL = "pp_last_portal";
const sandboxFirms: { slug: string; name: string }[] = import.meta.env.DEV
  ? JSON.parse(import.meta.env.VITE_STRIPE_SANDBOX_FIRMS || "[]")
  : [];

export default function SignIn() {
  useSeo("Sign in · Practice Portal", "Sign in to Practice Portal as a client or as an attorney or staff member.");
  const [params, setParams] = useSearchParams();
  const selectedFirm = sandboxFirms.find(firm => firm.slug === params.get("tenant")?.trim().toLowerCase());
  const needsFirm = sandboxFirms.length > 1 && !selectedFirm;
  const [portal, setPortal] = useState<Portal>(() => {
    const q = params.get("tab");
    if (q === "staff" || q === "firm") return "firm";
    if (q === "client") return "client";
    try { return (localStorage.getItem(LAST_PORTAL) as Portal) || "firm"; } catch { return "firm"; }
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState<"" | "password" | "google">("");
  const [error, setError] = useState("");

  // Already signed in? Go straight to the right portal.
  const { user, status } = useAuth();
  useEffect(() => {
    if (user && status === "authenticated" && !params.has("tab")) goToApp(homeFor(user));
  }, [user, status, params]);

  const emailErr = touched && !isEmail(email) ? "Enter the email you sign in with." : "";
  const passErr = touched && !password ? "Enter your password." : "";

  const done = (home: string) => {
    try { localStorage.setItem(LAST_PORTAL, portal); } catch { /* ignore */ }
    goToApp(home);
  };

  function chooseFirm(slug: string) {
    const next = new URLSearchParams(params);
    next.set("tenant", slug);
    next.set("tab", portal === "firm" ? "staff" : "client");
    setParams(next, { replace: true });
    setError("");
    setPassword("");
    setTouched(false);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (needsFirm || busy) return;
    setTouched(true);
    if (!isEmail(email) || !password) return;
    setBusy("password");
    setError("");
    try { done(await signIn(email, password)); } catch (err) { setError(friendlyAuthError(err)); setBusy(""); }
  }
  async function google() {
    setBusy("google");
    setError("");
    try { done(await signInWithGoogle(portal)); } catch (err) { setError(friendlyAuthError(err)); setBusy(""); }
  }

  const roles: [Portal, string, string, typeof User][] = [["client", "I'm a client", "Follow my case", User], ["firm", "I work at a firm", "Attorney or staff", Scale]];
  return (
    <AuthLayout side="Your case, from both sides." sideText="Clients follow their case. Firms run every matter. One sign-in for both."
      topRight={<>New to Practice Portal? <Link to={PATHS.demo} className="font-extrabold underline-offset-4 hover:underline">Book a demo</Link></>}>
      <CardHeader title="Sign in" sub="Who's signing in today?" />
      <div role="radiogroup" aria-label="Account type" className="mb-5 grid grid-cols-2 gap-3">
        {roles.map(([key, label, sub, I]) => {
          const on = portal === key;
          return (
            <button key={key} type="button" role="radio" aria-checked={on} onClick={() => setPortal(key)}
              className={cx("relative rounded-[20px] border-2 p-4 text-left transition", on ? "border-pp-flame bg-[#FFF8F2]" : "border-[#F0E4D8] hover:border-[#E8D5C2]")}>
              {on && <span className="absolute right-3.5 top-3.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-pp-flame"><Check size={13} strokeWidth={3} className="text-white" aria-hidden /></span>}
              <span className={cx("grid h-10 w-10 place-items-center rounded-xl", on ? "pp-cta-bg" : "bg-pp-peach")}><I size={19} className={on ? "text-white" : "text-pp-flame"} aria-hidden /></span>
              <b className="mt-3 block text-[15.5px]">{label}</b><small className="text-[12.5px] text-pp-sub">{sub}</small>
            </button>
          );
        })}
      </div>
      {error && <Notice>{error}</Notice>}
      <form onSubmit={onSubmit} noValidate>
        {sandboxFirms.length > 1 && (
          <Field label="Test firm" htmlFor="test-firm" hint="Choose the firm where your account was created.">
            <select id="test-firm" className={inputCls()} required disabled={!!busy}
              value={selectedFirm?.slug || ""} onChange={event => chooseFirm(event.target.value)}>
              <option value="" disabled>Choose your firm</option>
              {sandboxFirms.map(firm => <option key={firm.slug} value={firm.slug}>{firm.name}</option>)}
            </select>
          </Field>
        )}
        <Field label={portal === "firm" ? "Work email" : "Email"} htmlFor="email" error={emailErr}>
          <input id="email" type="email" autoComplete="username" className={inputCls(!!emailErr)} value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder={portal === "firm" ? "name@firm.com" : "you@example.com"} />
        </Field>
        <Field label="Password" htmlFor="password" error={passErr}
          aside={<Link to={portalAuthPath(PATHS.forgot, portal, params.get("tenant"))} className="font-bold text-pp-flame hover:underline">Forgot password?</Link>}>
          <div className="relative">
            <input id="password" type={show ? "text" : "password"} autoComplete="current-password" className={cx(inputCls(!!passErr), "pr-12")} value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-pp-sub">
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </Field>
        <Button type="submit" className="mt-1 w-full" disabled={!!busy || needsFirm}>{busy === "password" ? "Signing in…" : portal === "firm" ? "Sign in to my firm" : "Sign in to my case"}</Button>
      </form>
      {googleEnabled && (
        <>
          <div className="my-4 flex items-center gap-3 text-[13px] text-[#9AA1B8] before:h-px before:flex-1 before:bg-[#F0E4D8] after:h-px after:flex-1 after:bg-[#F0E4D8]">or</div>
          <Button type="button" variant="outline" className="w-full border-2 border-[#F0E4D8]" onClick={google} disabled={!!busy || needsFirm}>{GOOGLE}{busy === "google" ? "Opening Google…" : "Continue with Google"}</Button>
        </>
      )}
      <p className="mt-6 text-center text-[13.5px] text-pp-sub">
        {portal === "client"
          ? <>New client? <Link to={PATHS.createAccount} className="font-bold text-pp-ink hover:underline">Create your account</Link></>
          : <>Your firm isn't on Practice Portal yet? <Link to={PATHS.pilot} className="font-bold text-pp-ink hover:underline">Get set up</Link></>}
      </p>
    </AuthLayout>
  );
}
