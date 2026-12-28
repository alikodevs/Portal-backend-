import { Link } from "react-router-dom";
import type { ReactNode, ComponentProps } from "react";
import { Check, type LucideIcon } from "lucide-react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "navy" | "orange" | "glass" | "outline" | "white" | "peach";
const VARIANTS: Record<Variant, string> = {
  navy: "bg-pp-navy text-white hover:bg-pp-navy2",
  orange: "pp-cta-bg text-white shadow-pp-cta hover:brightness-105",
  glass: "border-[1.5px] border-pp-navy/25 bg-white/25 text-pp-navy hover:bg-white/40", // secondary on orange
  outline: "border-[1.5px] border-[#E8DED3] text-pp-ink hover:bg-pp-cream",
  white: "bg-white text-pp-navy hover:bg-pp-peach",
  peach: "bg-pp-peach text-pp-navy hover:bg-[#FFE6D2]",
};
const SIZES = { md: "px-6 py-[15px] text-[15.5px]", sm: "px-[18px] py-[11px] text-[14.5px]" };
const base = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[14px] font-bold transition";

type BtnProps = { variant?: Variant; size?: keyof typeof SIZES; className?: string; children: ReactNode };

export function ButtonLink({ to, variant = "navy", size = "md", className, children }: BtnProps & { to: string }) {
  return <Link to={to} className={cx(base, SIZES[size], VARIANTS[variant], className)}>{children}</Link>;
}

export function Button({ variant = "navy", size = "md", className, children, ...rest }: BtnProps & ComponentProps<"button">) {
  return (
    <button {...rest} className={cx(base, SIZES[size], VARIANTS[variant], "disabled:cursor-not-allowed disabled:opacity-60", className)}>
      {children}
    </button>
  );
}

export const Container = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cx("mx-auto w-full max-w-pp-page px-5 md:px-10 lg:px-20", className)}>{children}</div>
);

export const H2 = ({ children, className }: { children: ReactNode; className?: string }) => (
  <h2 className={cx("pp-display max-w-[940px] text-[36px] md:text-[52px] lg:text-[58px]", className)}>{children}</h2>
);

export const Lede = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cx("mt-4 max-w-[640px] text-[17px] leading-relaxed text-pp-sub md:text-[19px]", className)}>{children}</p>
);

type Tone = "white" | "cream" | "peach" | "navy" | "orange";
const TONE: Record<Tone, string> = {
  white: "pt-20 md:pt-[120px]",
  cream: "mt-20 border-y border-pp-line bg-pp-cream py-20 md:mt-[120px] md:py-[110px]",
  peach: "mt-20 bg-pp-peach py-20 md:mt-[120px] md:py-[110px]",
  navy: "pp-navy-bg mt-20 py-20 text-white md:mt-[120px] md:py-[110px]",
  orange: "pp-orange-bg mt-20 py-20 text-pp-navy md:mt-[120px] md:py-[110px]",
};

export function Section({ title, lede, children, tone = "white", id, className }: {
  title?: ReactNode; lede?: ReactNode; children?: ReactNode; tone?: Tone; id?: string; className?: string;
}) {
  return (
    <section id={id} className={cx(TONE[tone], className)}>
      <Container>
        {title && <H2 className={tone === "navy" ? "text-white" : ""}>{title}</H2>}
        {lede && <Lede className={tone === "navy" ? "text-pp-mist" : tone === "orange" ? "font-medium text-pp-brown" : ""}>{lede}</Lede>}
        {children}
      </Container>
    </section>
  );
}

export function IconTile({ icon: Icon, color = "#F36302", size = 46 }: { icon: LucideIcon; color?: string; size?: number }) {
  return (
    <span className="grid flex-none place-items-center rounded-[14px]" style={{ width: size, height: size, background: `${color}1F` }}>
      <Icon size={Math.round(size * 0.46)} color={color} aria-hidden />
    </span>
  );
}

export function FeatureCard({ icon, title, text, dark }: { icon: LucideIcon; title: string; text: string; dark?: boolean }) {
  return (
    <div className={cx("rounded-pp-card border p-7", dark ? "border-pp-steel bg-pp-card" : "border-pp-line bg-pp-cream")}>
      <IconTile icon={icon} color={dark ? "#FEB402" : "#F36302"} />
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      <p className={cx("mt-2 text-[15px] leading-relaxed", dark ? "text-pp-mist" : "text-pp-sub")}>{text}</p>
    </div>
  );
}

export function CheckList({ items, light, className }: { items: readonly string[]; light?: boolean; className?: string }) {
  return (
    <ul className={cx("space-y-2.5", className)}>
      {items.map((x) => (
        <li key={x} className="flex items-start gap-2.5 text-[15.5px]">
          <Check size={18} strokeWidth={2.5} className={cx("mt-0.5 flex-none", light ? "text-pp-amber" : "text-pp-flame")} aria-hidden />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

export const Crumb = ({ children }: { children: ReactNode }) => <p className="mb-4 text-sm font-bold text-pp-navy">{children}</p>;

export function Field({ label, error, hint, children, aside, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; aside?: ReactNode; htmlFor?: string }) {
  return (
    <div className="mb-4">
      <div className="mb-1.5 flex justify-between text-sm font-bold"><label htmlFor={htmlFor}>{label}</label>{aside}</div>
      {children}
      {error ? <p role="alert" className="mt-1.5 text-[13px] text-rose-600">{error}</p>
        : hint ? <p className="mt-1.5 text-[13px] text-pp-sub">{hint}</p> : null}
    </div>
  );
}

export const inputCls = (err?: boolean) => cx(
  "w-full rounded-[14px] border-2 bg-white px-4 py-3 text-[15px] text-pp-ink placeholder:text-[#9AA1B8] outline-none transition",
  err ? "border-rose-500 focus:ring-4 focus:ring-rose-500/10" : "border-[#F0E4D8] focus:border-pp-navy focus:ring-4 focus:ring-pp-navy/10",
);

export function Notice({ tone = "error", children }: { tone?: "error" | "ok"; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("mb-4 rounded-[14px] px-4 py-3 text-sm",
      tone === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800")}>{children}</div>
  );
}
