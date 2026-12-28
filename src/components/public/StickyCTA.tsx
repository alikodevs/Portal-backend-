import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Phone, CalendarCheck } from "lucide-react";
import { FIRM_INFO } from "@/lib/constants";

/**
 * Mobile-only sticky conversion bar. Appears after the user scrolls past
 * the hero so it never competes with the primary hero CTAs.
 */
const StickyCTA = () => {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const tel = FIRM_INFO.locations[0].phone.replace(/\D/g, "");

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-50 lg:hidden transition-transform duration-300 ${
        show ? "translate-y-0" : "translate-y-full"
      }`}
    >
      <div className="border-t border-primary-foreground/10 bg-primary/95 backdrop-blur-md px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2">
          <a
            href={`tel:${tel}`}
            className="flex flex-1 items-center justify-center gap-2 rounded-md border border-primary-foreground/25 px-3 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-foreground/10"
          >
            <Phone className="h-4 w-4 text-accent" />
            Call Now
          </a>
          <Link
            to="/book"
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-accent px-3 py-2.5 text-sm font-semibold text-accent-foreground shadow-gold transition-opacity hover:opacity-90"
          >
            <CalendarCheck className="h-4 w-4" />
            Free Evaluation
          </Link>
        </div>
      </div>
    </div>
  );
};

export default StickyCTA;
