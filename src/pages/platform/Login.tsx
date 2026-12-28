import { usePageTitle } from "@/lib/platform/title";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import logoLight from "@/assets/brand/logo-light.png";
import { api, ApiError, setPlatformToken } from "@/lib/platform/api";
import { Button, Field, Input } from "@/components/platform/ui";

export function AuthFrame({ children, title, sub }: { children: React.ReactNode; title: string; sub: string }) {
  usePageTitle("Practice Portal Admin");
  return (
    <div className="pp-admin grid min-h-screen place-items-center bg-[linear-gradient(160deg,#FEB402_0%,#FA8A0A_45%,#F36302_100%)] p-4">
      <div className="w-full max-w-[440px]">
        <div className="mb-6 flex justify-center">
          <span className="rounded-[22px] bg-white px-6 py-4 shadow-pop"><img src={logoLight} alt="Practice Portal" width={220} height={52} className="h-12 w-auto" /></span>
        </div>
        <div className="rounded-[28px] bg-white p-7 shadow-pop md:p-9">
          <p className="mb-1 inline-block rounded-full bg-navy px-2.5 py-0.5 text-[11px] font-bold text-white">Admin</p>
          <h1 className="text-[26px] font-extrabold tracking-[-0.03em] text-ink">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-sub">{sub}</p>
          {children}
        </div>
        <p className="mt-5 text-center text-[12.5px] font-medium text-[#3A1D05]">For the Practice Portal team only. Firms and clients sign in on the main site.</p>
      </div>
    </div>
  );
}

export default function Login() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ ok?: boolean; needsCode?: boolean; token?: string; admin?: unknown }>("/auth/login", { method: "POST", body: { email, password, code: needsCode ? code : undefined } });
      if (r.needsCode) { setNeedsCode(true); setBusy(false); return; }
      if (r.token) setPlatformToken(r.token);
      qc.clear();
      const next = params.get("next");
      nav(next && next.startsWith("/platform") && !next.startsWith("//") ? next : "/platform", { replace: true });
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <AuthFrame title={needsCode ? "Enter your code" : "Sign in"} sub={needsCode ? "Open your authenticator app and enter the 6-digit code." : "Manage firms, plans, leads and the website."}>
      {error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">{error}</p>}
      <form onSubmit={submit} className="space-y-4" noValidate>
        {!needsCode ? (
          <>
            <Field label="Email" htmlFor="email"><Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Password" htmlFor="pw">
              <div className="relative">
                <Input id="pw" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-sub">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </div>
            </Field>
          </>
        ) : (
          <Field label="6-digit code" htmlFor="code">
            <Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))} className="text-center text-lg tracking-[.4em]" />
          </Field>
        )}
        <Button type="submit" className="h-11 w-full" loading={busy} icon={needsCode ? <ShieldCheck size={17} /> : undefined}>{needsCode ? "Verify and sign in" : "Sign in"}</Button>
        {!needsCode && <p className="text-center text-[13px] text-sub">Want to earn referrals? <Link to="/platform/sales/register" className="font-semibold text-flame hover:underline">Apply as a sales partner</Link></p>}
        {needsCode && <button type="button" className="w-full text-center text-[13px] font-semibold text-sub hover:text-ink" onClick={() => { setNeedsCode(false); setCode(""); }}>Use a different account</button>}
      </form>
    </AuthFrame>
  );
}
