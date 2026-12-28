import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";
import { ReactNode, useRef } from "react";

interface VibrantCardProps {
  children: ReactNode;
  className?: string;
  variant?: "default" | "gradient" | "glass" | "neon";
  color?: "gold" | "teal" | "purple" | "rainbow";
}

export const VibrantCard = ({ 
  children, 
  className, 
  variant = "default",
  color = "gold" 
}: VibrantCardProps) => {
  const cardRef = useRef<HTMLDivElement>(null);
  
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  
  const mouseXSpring = useSpring(x);
  const mouseYSpring = useSpring(y);
  
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["8deg", "-8deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-8deg", "8deg"]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    
    const rect = cardRef.current.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const xPct = mouseX / width - 0.5;
    const yPct = mouseY / height - 0.5;
    
    x.set(xPct);
    y.set(yPct);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  const variantStyles = {
    default: "bg-card border-2 border-border/30",
    gradient: "bg-gradient-to-br from-card via-card to-accent/5 border-2 border-accent/20",
    glass: "glass-vibrant",
    neon: "bg-card/95 neon-border",
  };

  const colorStyles = {
    gold: "hover:shadow-gold hover:border-accent/50",
    teal: "hover:shadow-teal hover:border-highlight/50",
    purple: "hover:shadow-purple hover:border-purple/50",
    rainbow: "hover:shadow-colorful",
  };

  const glowGradients = {
    gold: "from-accent/20 via-transparent to-transparent",
    teal: "from-highlight/20 via-transparent to-transparent",
    purple: "from-purple/20 via-transparent to-transparent",
    rainbow: "from-accent/15 via-highlight/10 to-purple/15",
  };

  return (
    <motion.div
      ref={cardRef}
      className={cn(
        "relative rounded-2xl p-6 transition-all duration-500 overflow-hidden",
        variantStyles[variant],
        colorStyles[color],
        className
      )}
      style={{
        rotateX,
        rotateY,
        transformStyle: "preserve-3d",
      }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, type: "spring" }}
    >
      {/* Animated gradient background */}
      <motion.div
        className={cn(
          "absolute inset-0 rounded-2xl bg-gradient-to-br opacity-0 transition-opacity duration-500",
          glowGradients[color]
        )}
        whileHover={{ opacity: 1 }}
      />

      {/* Shine effect */}
      <motion.div
        className="absolute inset-0 rounded-2xl overflow-hidden"
        initial={false}
      >
        <motion.div
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -skew-x-12"
          initial={{ x: "-100%" }}
          whileHover={{ x: "200%" }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
        />
      </motion.div>

      {/* Content with 3D effect */}
      <div 
        className="relative z-10"
        style={{ transform: "translateZ(50px)" }}
      >
        {children}
      </div>

      {/* Decorative corner elements */}
      <div className="absolute top-3 left-3 w-6 h-6">
        <div className="w-full h-0.5 bg-gradient-to-r from-accent/50 to-transparent rounded-full" />
        <div className="w-0.5 h-full bg-gradient-to-b from-accent/50 to-transparent rounded-full" />
      </div>
      <div className="absolute top-3 right-3 w-6 h-6">
        <div className="w-full h-0.5 bg-gradient-to-l from-accent/50 to-transparent rounded-full" />
        <div className="absolute right-0 w-0.5 h-full bg-gradient-to-b from-accent/50 to-transparent rounded-full" />
      </div>
      <div className="absolute bottom-3 left-3 w-6 h-6">
        <div className="absolute bottom-0 w-full h-0.5 bg-gradient-to-r from-accent/50 to-transparent rounded-full" />
        <div className="w-0.5 h-full bg-gradient-to-t from-accent/50 to-transparent rounded-full" />
      </div>
      <div className="absolute bottom-3 right-3 w-6 h-6">
        <div className="absolute bottom-0 w-full h-0.5 bg-gradient-to-l from-accent/50 to-transparent rounded-full" />
        <div className="absolute right-0 w-0.5 h-full bg-gradient-to-t from-accent/50 to-transparent rounded-full" />
      </div>
    </motion.div>
  );
};