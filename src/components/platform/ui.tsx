import {
  createContext, forwardRef, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Search, X } from "lucide-react";
import { initials } from "@/lib/platform/format";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- buttons ----------
type Variant = "primary" | "accent" | "outline" | "ghost" | "danger";
const V: Record<Variant, string> = {
  primary: "bg-navy text-white hover:bg-navy-3",
  accent: "bg-gradient-to-r from-sun to-flame text-white shadow-[0_10px_24px_-12px_rgba(243,99,2,.8)] hover:brightness-105",
  outline: "border border-line bg-white text-ink hover:bg-cream",
  ghost: "text-ink hover:bg-cream",
  danger: "bg-rose-600 text-white hover:bg-rose-700",
};
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; loading?: boolean; icon?: ReactNode };
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button ref={ref} {...rest} disabled={disabled || loading}
      className={cx("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" ? "h-9 px-3 text-[13px]" : "h-10 px-4 text-sm", V[variant], className)}>
      {loading ? <Loader2 size={16} className="animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});
export function ButtonLink({ to, variant = "outline", size = "md", icon, children, className }: { to: string; variant?: Variant; size?: "sm" | "md"; icon?: ReactNode; children: ReactNode; className?: string }) {
  return <Link to={to} className={cx("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition", size === "sm" ? "h-9 px-3 text-[13px]" : "h-10 px-4 text-sm", V[variant], className)}>{icon}{children}</Link>;
}

// ---------- form controls ----------
const control = "w-full rounded-xl border bg-white px-3 text-sm text-ink outline-none transition placeholder:text-[#9AA1B8] focus:border-navy focus:ring-4 focus:ring-navy/10 disabled:bg-cream disabled:text-sub";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ invalid, className, ...p }, ref) {
  return <input ref={ref} {...p} aria-invalid={invalid || undefined} className={cx(control, "h-10", invalid ? "border-rose-400" : "border-line", className)} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(function Textarea({ invalid, className, ...p }, ref) {
  return <textarea ref={ref} {...p} aria-invalid={invalid || undefined} className={cx(control, "py-2.5 leading-relaxed", invalid ? "border-rose-400" : "border-line", className)} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(function Select({ invalid, className, children, ...p }, ref) {
  return <select ref={ref} {...p} className={cx(control, "h-10 pr-8", invalid ? "border-rose-400" : "border-line", className)}>{children}</select>;
});

export function Field({ label, hint, error, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-ink">{label}</label>
      {children}
      {error ? <p role="alert" className="text-[12.5px] text-rose-600">{error}</p> : hint ? <p className="text-[12.5px] text-sub">{hint}</p> : null}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="text-sm"><span className="font-semibold text-ink">{label}</span>{description && <span className="mt-0.5 block text-[12.5px] text-sub">{description}</span>}</label>
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cx("relative h-6 w-11 flex-none rounded-full transition disabled:opacity-50", checked ? "bg-flame" : "bg-[#D9D3CB]")}>
        <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = "Search", className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sub" aria-hidden />
      <Input type="search" aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

// ---------- surfaces ----------
export function Card({ children, className, pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={cx("rounded-2xl border border-line bg-white shadow-card", pad && "p-5", className)}>{children}</section>;
}
export function CardHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div><h2 className="text-[15px] font-bold text-ink">{title}</h2>{sub && <p className="mt-0.5 text-[13px] text-sub">{sub}</p>}</div>
      {action}
    </div>
  );
}

export function PageHeader({ title, sub, actions, back }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-[13px] font-semibold text-sub hover:text-ink"><ChevronLeft size={15} aria-hidden />{back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-extrabold tracking-[-0.03em] text-ink">{title}</h1>
          {sub && <p className="mt-1 text-sm text-sub">{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

// ---------- badges ----------
type Tone = "gray" | "green" | "amber" | "red" | "blue" | "violet" | "navy" | "orange";
const T: Record<Tone, string> = {
  gray: "bg-[#F1EEEA] text-[#5B6380]", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700", red: "bg-rose-50 text-rose-700",
  blue: "bg-sky-50 text-sky-700", violet: "bg-violet-50 text-violet-700", navy: "bg-navy text-white", orange: "bg-peach text-flame",
};
export function Badge({ tone = "gray", children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold", T[tone])}>
      {dot && <i className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}{children}
    </span>
  );
}

const STATUS: Record<string, [Tone, string]> = {
  ONBOARDING: ["blue", "Onboarding"], TRIAL: ["violet", "Trial"], TRIALING: ["violet", "Trial"], ACTIVE: ["green", "Active"], PAST_DUE: ["red", "Past due"],
  SUSPENDED: ["gray", "Suspended"], CANCELLED: ["gray", "Cancelled"], CANCELED: ["gray", "Cancelled"], INCOMPLETE: ["amber", "Awaiting payment"], PAUSED: ["gray", "Paused"],
  DRAFT: ["gray", "Draft"], OPEN: ["amber", "Open"], PAID: ["green", "Paid"], VOID: ["gray", "Void"], UNCOLLECTIBLE: ["red", "Uncollectible"],
  NEW: ["orange", "New"], CONTACTED: ["blue", "Contacted"], DEMO_SCHEDULED: ["violet", "Demo booked"], PILOT: ["amber", "Pilot"], WON: ["green", "Won"], LOST: ["gray", "Lost"],
  PENDING: ["blue", "Waiting on customer"], RESOLVED: ["green", "Resolved"], CLOSED: ["gray", "Closed"],
  INVITED: ["blue", "Invited"], DISABLED: ["gray", "Off"],
  LOW: ["gray", "Low"], NORMAL: ["blue", "Normal"], HIGH: ["amber", "High"], URGENT: ["red", "Urgent"],
  COMING_SOON: ["violet", "Coming soon"], ARCHIVED: ["gray", "Archived"],
};
export function StatusBadge({ status, overdue }: { status: string; overdue?: boolean }) {
  if (overdue) return <Badge tone="red" dot>Overdue</Badge>;
  const [tone, label] = STATUS[status] ?? ["gray", status];
  return <Badge tone={tone} dot>{label}</Badge>;
}

export function Avatar({ name, size = 32, tone = "navy" }: { name: string; size?: number; tone?: "navy" | "orange" }) {
  return (
    <span aria-hidden className={cx("grid flex-none place-items-center rounded-full font-bold text-white", tone === "navy" ? "bg-navy" : "bg-gradient-to-br from-sun to-flame")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>{initials(name)}</span>
  );
}

// ---------- tables ----------
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("overflow-x-auto", className)}><table className="w-full min-w-[720px] border-collapse text-sm">{children}</table></div>;
}
export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <th scope="col" className={cx("border-b border-line bg-cream/60 px-4 py-2.5 text-left text-[12px] font-semibold text-sub first:rounded-tl-2xl last:rounded-tr-2xl", className)}>{children}</th>
);
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => <td className={cx("border-b border-line/70 px-4 py-3 align-middle", className)}>{children}</td>;

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return <p className="px-4 py-3 text-[12.5px] text-sub">{total} {total === 1 ? "result" : "results"}</p>;
  return (
    <div className="flex items-center justify-between px-4 py-3 text-[13px] text-sub">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>
      <div className="flex gap-1">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={15} /></Button>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={15} /></Button>
      </div>
    </div>
  );
}

// ---------- states ----------
export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-peach text-flame">{icon}</span>}
      <p className="font-bold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-sub">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export const Skeleton = ({ className }: { className?: string }) => <div className={cx("animate-pulse rounded-xl bg-[#F1ECE6]", className)} aria-hidden />;
export function ErrorNote({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <span className="flex items-center gap-2"><AlertTriangle size={16} aria-hidden />{(error as Error)?.message ?? "Couldn't load this."}</span>
      {retry && <Button size="sm" variant="outline" onClick={retry}>Try again</Button>}
    </div>
  );
}
export function Notice({ tone = "info", children, className }: { tone?: "info" | "warn" | "ok"; children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-2xl border px-4 py-3 text-[13.5px]", className,
      tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900" : tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-line bg-cream text-ink")}>{children}</div>
  );
}

// ---------- modal ----------
export function Modal({ open, onClose, title, sub, children, footer, wide }: { open: boolean; onClose: () => void; title: string; sub?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not([data-close])")?.focus(), 30);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={cx("flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-pop sm:rounded-3xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div><h2 id={titleId} className="text-lg font-extrabold tracking-tight text-ink">{title}</h2>{sub && <p className="mt-0.5 text-[13px] text-sub">{sub}</p>}</div>
          <button data-close onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-sub hover:bg-cream hover:text-ink"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Confirm({ open, onClose, onConfirm, title, text, confirmLabel, danger, loading }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; text: ReactNode; confirmLabel: string; danger?: boolean; loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="outline" onClick={onClose}>Keep as is</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <div className="text-sm leading-relaxed text-ink">{text}</div>
    </Modal>
  );
}

// ---------- tabs ----------
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={cx("relative -mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition",
            value === t.key ? "border-flame text-ink" : "border-transparent text-sub hover:text-ink")}>
          {t.label}{t.count !== undefined && <span className="rounded-full bg-cream px-1.5 text-[11px] text-sub">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- toasts ----------
type ToastT = { id: number; text: string; tone: "ok" | "error" };
const ToastCtx = createContext<(text: string, tone?: "ok" | "error") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastT[]>([]);
  const push = useCallback((text: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx("pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-pop", t.tone === "ok" ? "bg-navy text-white" : "bg-rose-600 text-white")}>
            {t.tone === "ok" ? <CheckCircle2 size={18} className="mt-px flex-none text-sun" aria-hidden /> : <AlertTriangle size={18} className="mt-px flex-none" aria-hidden />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- KPI tile ----------
export function Stat({ label, value, foot, tone }: { label: string; value: ReactNode; foot?: ReactNode; tone?: "default" | "dark" }) {
  return (
    <div className={cx("rounded-2xl border p-5", tone === "dark" ? "border-navy bg-navy text-white" : "border-line bg-white shadow-card")}>
      <p className={cx("text-[13px] font-semibold", tone === "dark" ? "text-mist" : "text-sub")}>{label}</p>
      <p className="mt-2 text-[30px] font-extrabold leading-none tracking-[-0.04em]">{value}</p>
      {foot && <div className={cx("mt-2.5 text-[12.5px]", tone === "dark" ? "text-mist" : "text-sub")}>{foot}</div>}
    </div>
  );
}
