import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, Scale, ChevronRight, Phone, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PUBLIC_NAV, FIRM_INFO } from "@/lib/constants";
import { useTenant } from "@/contexts/TenantContext";

const PublicHeader = () => {
  const { branding } = useTenant();
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname.startsWith(path);
  };

  // On the home route, the hero is dark — keep header transparent at top.
  // On other routes, render with solid background immediately for legibility.
  const onHome = location.pathname === "/";
  const solid = scrolled || !onHome;

  const phone = FIRM_INFO.locations[0]?.phone ?? "";
  const phoneHref = `tel:${phone.replace(/[^+\d]/g, "")}`;

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-colors duration-300",
        solid
          ? "bg-background/95 backdrop-blur-md border-b border-border shadow-sm"
          : "bg-transparent"
      )}
    >
      {/* Top contact utility bar */}
      <div
        className={cn(
          "hidden md:block border-b transition-colors",
          solid
            ? "bg-primary text-primary-foreground border-primary/40"
            : "bg-primary/80 text-primary-foreground border-primary-foreground/10 backdrop-blur-md"
        )}
      >
        <div className="container flex items-center justify-between gap-6 py-2">
          <a
            href={phoneHref}
            className="group flex items-center gap-2.5"
            aria-label={`Call us at ${phone}`}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-sm">
              <Phone className="h-4 w-4" />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase tracking-wider text-primary-foreground/70">
                Call us today
              </span>
              <span className="text-base lg:text-lg font-bold tracking-tight group-hover:text-accent transition-colors">
                {phone}
              </span>
            </span>
          </a>

          <a
            href={`mailto:${FIRM_INFO.email}`}
            className="hidden lg:flex items-center gap-2 text-sm text-primary-foreground/90 hover:text-accent transition-colors"
            aria-label={`Email ${FIRM_INFO.email}`}
          >
            <Mail className="h-4 w-4" />
            <span className="font-medium">{FIRM_INFO.email}</span>
          </a>
        </div>
      </div>

      <div className="container flex h-16 lg:h-20 items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-3 shrink-0">
          <img
            src={solid ? "/practice-portal-icon.png" : "/practice-portal-icon-dark.png"}
            alt={branding.firm_name || "Practice Portal"}
            className="h-11 w-11 object-contain shrink-0"
          />
          <div className="flex flex-col leading-tight">
            <span
              className={cn(
                "font-display text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap",
                solid ? "text-foreground" : "text-primary-foreground"
              )}
            >
              <span className="text-accent">{branding.firm_name || "Practice Portal"}</span>
            </span>
            <span
              className={cn(
                "text-[11px] tracking-wide hidden sm:block",
                solid ? "text-muted-foreground" : "text-primary-foreground/70"
              )}
            >
              Immigration · Personal Injury · Family Law
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {PUBLIC_NAV.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "relative px-4 py-2 text-sm font-medium transition-colors rounded-md",
                isActive(item.path)
                  ? "text-accent"
                  : solid
                  ? "text-foreground/80 hover:text-foreground"
                  : "text-primary-foreground/85 hover:text-primary-foreground"
              )}
            >
              {item.label}
              {isActive(item.path) && (
                <span className="absolute left-3 right-3 -bottom-0.5 h-0.5 bg-accent rounded-full" />
              )}
            </Link>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2 lg:flex">
          <Link to="/login">
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "font-medium",
                solid ? "text-foreground" : "text-primary-foreground hover:text-primary-foreground hover:bg-primary-foreground/10"
              )}
            >
              Client Login
            </Button>
          </Link>
          <Link to="/book">
            <Button
              size="sm"
              className="font-semibold bg-accent text-accent-foreground hover:bg-accent/90"
            >
              Book Consultation
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "lg:hidden",
            solid ? "text-foreground" : "text-primary-foreground"
          )}
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Toggle menu"
          aria-expanded={isOpen}
        >
          {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {/* Mobile Navigation */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full bg-background border-b border-border shadow-md lg:hidden">
          <nav className="container flex flex-col gap-1 py-4" aria-label="Mobile">
            {PUBLIC_NAV.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsOpen(false)}
                className={cn(
                  "flex items-center justify-between px-3 py-3 text-base font-medium rounded-md transition-colors",
                  isActive(item.path)
                    ? "text-accent bg-accent/10"
                    : "text-foreground hover:bg-secondary"
                )}
              >
                <span>{item.label}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
            <hr className="my-3 border-border" />
            <div className="flex flex-col gap-2">
              <Link to="/login" onClick={() => setIsOpen(false)}>
                <Button variant="outline" className="w-full font-medium">
                  Client Login
                </Button>
              </Link>
              <Link to="/book" onClick={() => setIsOpen(false)}>
                <Button className="w-full font-semibold bg-accent text-accent-foreground hover:bg-accent/90">
                  Book Consultation
                </Button>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};

export default PublicHeader;
