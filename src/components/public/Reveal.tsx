import { useEffect, useRef, useState, type ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  /** Delay in ms before the reveal transition starts */
  delay?: number;
  /** Direction the element travels in from */
  from?: "up" | "left" | "right" | "none";
  className?: string;
}

const offsets: Record<NonNullable<RevealProps["from"]>, string> = {
  up: "translate-y-8",
  left: "-translate-x-8",
  right: "translate-x-8",
  none: "",
};

/**
 * Scroll-triggered reveal wrapper. Honors prefers-reduced-motion by
 * rendering content immediately without transform.
 */
const Reveal = ({ children, delay = 0, from = "up", className = "" }: RevealProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setVisible(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -60px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out will-change-transform motion-reduce:transition-none ${
        visible ? "opacity-100 translate-x-0 translate-y-0" : `opacity-0 ${offsets[from]}`
      } ${className}`}
    >
      {children}
    </div>
  );
};

export default Reveal;
