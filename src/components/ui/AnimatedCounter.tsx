import { motion, animate } from "framer-motion";
import { useEffect, useState } from "react";
import { useInView } from "framer-motion";
import { useRef } from "react";

interface AnimatedCounterProps {
  value: number | string;
  label?: string;
  className?: string;
}

export const AnimatedCounter = ({ value, label, className }: AnimatedCounterProps) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true });
  const [displayValue, setDisplayValue] = useState("0");
  
  // Handle both string and number values
  const stringValue = typeof value === 'number' ? value.toString() : value;
  const numericPart = typeof value === 'number' ? value : parseInt(stringValue.replace(/\D/g, '')) || 0;
  const hasPlus = stringValue.includes('+');
  const isTextOnly = typeof value === 'string' && isNaN(parseInt(stringValue));

  useEffect(() => {
    if (isInView && !isTextOnly) {
      const controls = animate(0, numericPart, {
        duration: 2,
        ease: "easeOut",
        onUpdate: (latest) => {
          // Format large numbers with commas
          const formatted = Math.floor(latest).toLocaleString();
          setDisplayValue(formatted + (hasPlus ? '+' : ''));
        },
      });
      return () => controls.stop();
    } else if (isTextOnly) {
      setDisplayValue(stringValue);
    }
  }, [isInView, numericPart, hasPlus, isTextOnly, stringValue]);

  // If no label, return simple span for inline use
  if (!label) {
    return (
      <span ref={ref} className={className}>
        {displayValue}
      </span>
    );
  }

  return (
    <motion.div 
      ref={ref}
      className={`text-center relative group ${className || ''}`}
      initial={{ opacity: 0, scale: 0.5 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, type: "spring" }}
    >
      <motion.div 
        className="font-display text-3xl md:text-4xl font-bold text-primary"
        whileHover={{ scale: 1.1 }}
        transition={{ type: "spring", stiffness: 300 }}
      >
        {displayValue}
      </motion.div>
      <div className="text-sm font-medium text-primary/70 mt-1">{label}</div>
      <motion.div 
        className="absolute -inset-4 bg-accent/10 rounded-xl -z-10"
        initial={{ opacity: 0, scale: 0 }}
        whileHover={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
      />
    </motion.div>
  );
};
