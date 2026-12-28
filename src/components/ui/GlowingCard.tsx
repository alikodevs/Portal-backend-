import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ReactNode, useRef, useState } from "react";

interface GlowingCardProps {
  children: ReactNode;
  className?: string;
  glowColor?: "accent" | "primary" | "success" | "teal" | "purple" | "rainbow";
  hoverEffect?: "lift" | "scale" | "glow" | "all";
}

export const GlowingCard = ({ 
  children, 
  className, 
  glowColor = "accent",
  hoverEffect = "all" 
}: GlowingCardProps) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [mousePosition, setMousePosition] = useState({ x: 50, y: 50 });

  const glowColors = {
    accent: "hover:shadow-[0_0_40px_rgba(234,179,8,0.35)]",
    primary: "hover:shadow-[0_0_40px_rgba(30,41,59,0.35)]",
    success: "hover:shadow-[0_0_40px_rgba(34,197,94,0.35)]",
    teal: "hover:shadow-[0_0_40px_rgba(20,184,166,0.35)]",
    purple: "hover:shadow-[0_0_40px_rgba(139,92,246,0.35)]",
    rainbow: "hover:shadow-[0_0_40px_rgba(234,179,8,0.25),0_0_60px_rgba(139,92,246,0.15)]",
  };

  const borderColors = {
    accent: "hover:border-accent/50",
    primary: "hover:border-primary/50",
    success: "hover:border-success/50",
    teal: "hover:border-highlight/50",
    purple: "hover:border-purple/50",
    rainbow: "hover:border-accent/40",
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setMousePosition({ x, y });
  };

  const hoverVariants = {
    lift: { y: -12 },
    scale: { scale: 1.03 },
    glow: { y: -4 },
    all: { y: -12, scale: 1.02 },
  };

  return (
    <motion.div
      ref={cardRef}
      className={cn(
        "relative rounded-2xl border-2 border-border/30 bg-card/90 backdrop-blur-sm p-6",
        "transition-all duration-500 ease-out overflow-hidden",
        glowColors[glowColor],
        borderColors[glowColor],
        className
      )}
      whileHover={hoverVariants[hoverEffect]}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5 }}
      onMouseMove={handleMouseMove}
      style={{
        "--mouse-x": `${mousePosition.x}%`,
        "--mouse-y": `${mousePosition.y}%`,
      } as React.CSSProperties}
    >
      {/* Gradient overlay that follows mouse */}
      <div 
        className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
        style={{
          background: `radial-gradient(circle at ${mousePosition.x}% ${mousePosition.y}%, hsl(40 95% 52% / 0.15), transparent 50%)`,
        }}
      />
      
      {/* Animated gradient border on hover */}
      <div className="absolute inset-0 rounded-2xl opacity-0 hover:opacity-100 transition-opacity duration-500">
        <div 
          className="absolute inset-0 rounded-2xl"
          style={{
            background: 'linear-gradient(135deg, hsl(40 95% 52% / 0.2), hsl(175 80% 40% / 0.1), hsl(270 70% 55% / 0.2))',
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10">
        {children}
      </div>

      {/* Corner accents */}
      <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-accent/0 hover:border-accent/50 rounded-tl-2xl transition-colors duration-300" />
      <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-accent/0 hover:border-accent/50 rounded-tr-2xl transition-colors duration-300" />
      <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-accent/0 hover:border-accent/50 rounded-bl-2xl transition-colors duration-300" />
      <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-accent/0 hover:border-accent/50 rounded-br-2xl transition-colors duration-300" />
    </motion.div>
  );
};