import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] font-semibold transition-all duration-200 ease-[var(--ease-out-soft)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
  {
    variants: {
      variant: {
        primary: "bg-ink text-white hover:bg-ink-3 shadow-[0_1px_0_rgb(255_255_255/0.06)_inset] dark:bg-[#f2eee6] dark:text-[#101010] dark:hover:bg-gold-light",
        gold: "shine bg-gold text-ink hover:bg-gold-light shadow-gold hover:-translate-y-0.5",
        outline: "border border-line-strong bg-white text-ink hover:border-ink hover:bg-cream",
        "outline-light": "border border-white/25 bg-transparent text-white hover:border-gold hover:text-gold",
        ghost: "text-ink hover:bg-cream",
        "ghost-light": "text-white/80 hover:text-white hover:bg-white/10",
        link: "text-ink underline-offset-4 hover:underline px-0 h-auto",
        destructive: "bg-danger text-white hover:bg-danger/90",
        subtle: "bg-cream text-ink hover:bg-line",
      },
      size: {
        sm: "h-9 px-3.5 text-[13px] [&_svg]:size-4",
        md: "h-11 px-5 text-sm [&_svg]:size-4",
        lg: "h-12 px-7 text-[13px] uppercase tracking-[0.14em] [&_svg]:size-4",
        icon: "size-10 [&_svg]:size-[18px]",
        "icon-sm": "size-8 [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean; loading?: boolean };

export function Button({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} disabled={asChild ? undefined : disabled || loading} aria-busy={loading || undefined} {...props}>
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}
