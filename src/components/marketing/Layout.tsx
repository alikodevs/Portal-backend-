import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, X, ChevronRight } from "lucide-react";
import logoDark from "@/assets/brand/logo-dark.png";
import logoLight from "@/assets/brand/logo-light.png";
import { ButtonLink, Container, cx } from "@/components/marketing/ui";
import { PATHS } from "@/lib/marketing/routes";
import { useSite } from "@/lib/marketing/site";

const LINKS = [
  ["Product", PATHS.product], ["Practice areas", PATHS.practices], ["Client portal", PATHS.portal], ["Pricing", PATHS.pricing], ["Security", PATHS.security],
] as const;

/**
 * Floating white navigation bar. The logo always sits on white, so the orange
 * half of the mark never disappears into the orange hero.
 */
export function SiteNav() {
  const { site } = useSite();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // The bar is fixed to the top of the window on every page. A spacer keeps its
  // place in the layout, measured while the bar is at full size, so the page
  // doesn't jump when it shrinks on scroll. Fixed (not sticky) so it keeps
  // working inside hosts whose wrappers set overflow.
  const headerRef = useRef<HTMLElement>(null);
  const [space, setSpace] = useState<number>();
  const measurable = !scrolled && !open;
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el || !measurable) return;
    const ro = new ResizeObserver(() => setSpace(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [measurable]);
  return (
    <>
    <div aria-hidden className={space ? undefined : "h-[76px] md:h-[98px]"} style={space ? { height: space } : undefined} />
    <header ref={headerRef} className="fixed inset-x-0 top-0 z-50 px-3 pt-3 md:px-6 md:pt-[18px] lg:px-10">
      <div className={cx("mx-auto max-w-[1360px] rounded-[24px] bg-white shadow-pp-nav transition-all", scrolled ? "py-2" : "py-3",
        open && "max-h-[calc(100dvh-24px)] overflow-y-auto")}>
        <div className="flex items-center justify-between px-4 md:px-6">
          <Link to={PATHS.home} aria-label={`${site.name} home`} className="flex-none">
            <img src={logoLight} alt={site.name} width={236} height={56}
              className={cx("w-auto transition-all", scrolled ? "h-9 md:h-10" : "h-10 md:h-14")} />
          </Link>
          <nav className="hidden items-center gap-8 text-[15px] font-semibold text-pp-navy lg:flex" aria-label="Main">
            {LINKS.map(([label, to]) => (
              <NavLink key={to} to={to} className={({ isActive }) => cx("relative py-1 transition",
                isActive ? "font-bold after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded after:bg-pp-flame" : "opacity-85 hover:opacity-100")}>
                {label}
              </NavLink>
            ))}
            <NavLink to={PATHS.salesRegister} className={({ isActive }) => cx("relative py-1 transition",
              isActive ? "font-bold after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded after:bg-pp-flame" : "opacity-85 hover:opacity-100")}>
              Sales partners
            </NavLink>
          </nav>
          <div className="hidden items-center gap-5 lg:flex">
            <Link to={PATHS.signIn} className="text-[15px] font-bold text-pp-navy">Sign in</Link>
            <ButtonLink to={PATHS.demo} size="sm">Book a demo</ButtonLink>
          </div>
          <button className="rounded-lg p-2 text-pp-navy lg:hidden" onClick={() => setOpen((v) => !v)}
            aria-expanded={open} aria-controls="pp-mobile-menu" aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
        {open && (
          <div id="pp-mobile-menu" className="animate-pp-fade px-4 pb-5 pt-2 lg:hidden">
            {[...LINKS, ["Sales partners", PATHS.salesRegister] as const, ["About", PATHS.about] as const].map(([label, to]) => (
              <Link key={to} to={to} className="flex items-center justify-between border-b border-pp-line py-4 text-lg font-bold text-pp-ink">
                {label}<ChevronRight size={18} className="text-pp-sub" aria-hidden />
              </Link>
            ))}
            <ButtonLink to={PATHS.demo} className="mt-5 w-full">Book a demo</ButtonLink>
            <ButtonLink to={PATHS.signIn} variant="outline" className="mt-3 w-full">Sign in</ButtonLink>
          </div>
        )}
      </div>
    </header>
    </>
  );
}

export function SiteFooter() {
  const { site } = useSite();
  const col = (title: string, items: [string, string][]) => (
    <div>
      <p className="mb-3 font-bold text-white">{title}</p>
      <ul className="space-y-2">{items.map(([l, to]) => <li key={l}><Link to={to} className="hover:text-white">{l}</Link></li>)}</ul>
    </div>
  );
  return (
    <footer className="pp-navy-bg text-[14.5px] text-pp-mist">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div>
          <img src={logoDark} alt={site.name} width={255} height={60} className="mb-5 h-12 w-auto md:h-[60px]" />
          <p className="max-w-[300px] leading-relaxed">{site.footerBlurb}</p>
          {site.contactEmail && <a href={`mailto:${site.contactEmail}`} className="mt-3 inline-block font-semibold text-white hover:underline">{site.contactEmail}</a>}
        </div>
        {col("Product", [["Case boards", PATHS.product], ["Booking and intake", PATHS.product], ["Client portal", PATHS.portal], ["Pricing", PATHS.pricing]])}
        {col("Company", [["About", PATHS.about], ["Sales partners", PATHS.salesRegister], ["Security", PATHS.security], ["Book a demo", PATHS.demo], ["Sign in", PATHS.signIn]])}
        {col("Legal", [["Terms of service", PATHS.terms], ["Privacy policy", PATHS.privacy]])}
      </Container>
      <Container className="flex flex-col justify-between gap-2 border-t border-pp-steel py-6 text-[13px] md:flex-row">
        <span>© {new Date().getFullYear()} {site.name}. {site.city}.</span>
        <span>{site.domain}</span>
      </Container>
    </footer>
  );
}

/** Wraps every public marketing page. */
export function MarketingLayout() {
  return (
    <div className="pp min-h-screen bg-white">
      <AnnouncementBar />
      <Outlet />
      <SiteFooter />
    </div>
  );
}

/** Orange gradient hero with the floating nav on top. */
export function OrangeHero({ children, className, floor }: { children: ReactNode; className?: string; floor?: number }) {
  return (
    <div className={cx(floor ? "pp-hero-split" : "pp-orange-bg", "-mb-px text-pp-navy", className)}
      style={floor ? ({ "--pp-floor": `${floor}px` } as CSSProperties) : undefined}>
      <SiteNav />
      {children}
    </div>
  );
}

/** Standard inner-page hero: crumb, headline, lede, buttons and an optional visual. */
export function PageHero({ crumb, title, lede, actions, visual, center }: {
  crumb: string; title: ReactNode; lede: ReactNode; actions?: ReactNode; visual?: ReactNode; center?: boolean;
}) {
  return (
    <OrangeHero>
      <Container className={cx("pb-20 pt-14 md:pb-24 md:pt-16", visual ? "grid items-center gap-12 lg:grid-cols-[1.05fr_.95fr]" : "", center && "text-center")}>
        <div className={cx(center && "mx-auto max-w-[900px]")}>
          <p className="mb-4 text-sm font-bold">{crumb}</p>
          <h1 className="pp-display text-[40px] md:text-[56px] lg:text-[64px]">{title}</h1>
          <p className={cx("mt-5 max-w-[580px] text-[18px] font-medium leading-relaxed text-pp-brown md:text-[19px]", center && "mx-auto")}>{lede}</p>
          {actions && <div className={cx("mt-8 flex flex-wrap gap-3", center && "justify-center")}>{actions}</div>}
        </div>
        {visual && <div className="flex justify-center">{visual}</div>}
      </Container>
    </OrangeHero>
  );
}

/** Optional one-line notice above every page, switched on from the admin dashboard. */
function AnnouncementBar() {
  const { site } = useSite();
  const a = site.announcement;
  if (!a.enabled || !a.text.trim()) return null;
  const inner = <>{a.text}{a.link && <span className="ml-2 underline underline-offset-2">Learn more</span>}</>;
  const cls = "block bg-pp-navy px-4 py-2.5 text-center text-[13.5px] font-semibold text-white";
  if (!a.link) return <div className={cls}>{inner}</div>;
  return a.link.startsWith("/") ? <Link to={a.link} className={cls}>{inner}</Link> : <a href={a.link} className={cls} target="_blank" rel="noreferrer">{inner}</a>;
}
