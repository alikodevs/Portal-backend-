import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-gold font-semibold transition-all hover:scale-[1.01]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 shadow-sm",
        outline: "border border-border/80 bg-secondary/50 text-secondary-foreground hover:bg-secondary hover:text-foreground font-medium transition-all",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border/70 font-medium transition-all",
        ghost: "hover:bg-secondary/70 hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        // Custom Law Firm variants
        hero: "bg-primary text-primary-foreground hover:bg-primary/90 shadow-gold font-semibold",
        heroOutline: "border-2 border-border/80 text-foreground bg-secondary hover:bg-secondary/80 font-semibold",
        navyGold: "bg-secondary text-primary hover:bg-secondary/90 border border-primary/30 font-semibold",
        navy: "bg-[#09203e] text-white hover:bg-[#0c2a52] shadow-sm font-semibold transition-all hover:scale-[1.01]",
        cobalt: "bg-blue-600 text-white hover:bg-blue-700 shadow-sm font-semibold transition-all hover:scale-[1.01]",
        orange: "bg-[#f97316] text-white hover:bg-[#ea580c] shadow-sm font-semibold",
        success: "bg-success text-success-foreground hover:bg-success/90 shadow-sm",
        warning: "bg-warning text-warning-foreground hover:bg-warning/90 shadow-sm",
        info: "bg-info text-info-foreground hover:bg-info/90 shadow-sm",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3 text-xs",
        lg: "h-12 rounded-lg px-8 text-base",
        xl: "h-14 rounded-lg px-10 text-lg",
        icon: "h-10 w-10",
        iconSm: "h-8 w-8",
        iconLg: "h-12 w-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
