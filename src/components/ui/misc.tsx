import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "bg-cream text-ink-3 ring-1 ring-inset ring-line",
      gold: "bg-gold-soft text-gold-deep ring-1 ring-inset ring-gold/30",
      dark: "bg-ink text-gold",
      success: "bg-success-soft text-success",
      warning: "bg-warning-soft text-warning",
      danger: "bg-danger-soft text-danger",
      info: "bg-info-soft text-info",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export function Badge({ className, tone, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-[var(--radius-lg)] border border-line bg-white", className)} {...props} />;
}

export function CardHeader({ className, title, description, action }: { className?: string; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-line px-5 py-4", className)}>
      <div>
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("animate-pulse rounded-[var(--radius-md)] bg-line/70", className)} {...props} />;
}

export function Separator({ className }: { className?: string }) {
  return <hr className={cn("border-0 border-t border-line", className)} />;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-cream/50 px-6 py-14 text-center", className)}>
      {icon && <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-white text-gold-deep ring-1 ring-line [&_svg]:size-5">{icon}</div>}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionHeading({ eyebrow, title, subtitle, align = "center", tone = "light", className }: { eyebrow?: string; title: React.ReactNode; subtitle?: React.ReactNode; align?: "center" | "left"; tone?: "light" | "dark"; className?: string }) {
  return (
    <div className={cn(align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl", className)}>
      {eyebrow && <p className={cn("eyebrow mb-3", tone === "dark" ? "text-gold" : "text-gold-deep")}>{eyebrow}</p>}
      <h2 className={cn("text-[28px] font-bold leading-[1.15] sm:text-4xl", tone === "dark" ? "text-white" : "text-ink")}>{title}</h2>
      <div className={cn("mt-4 h-px w-12 bg-gold", align === "center" && "mx-auto")} />
      {subtitle && <p className={cn("mt-4 text-[15px] leading-relaxed sm:text-base", tone === "dark" ? "text-white/65" : "text-muted")}>{subtitle}</p>}
    </div>
  );
}

export function Price({ amount, compareAt, className, size = "md" }: { amount: string; compareAt?: string | null; className?: string; size?: "sm" | "md" | "lg" }) {
  return (
    <span className={cn("inline-flex items-baseline gap-2", className)}>
      <span className={cn("font-display font-bold text-ink", size === "lg" ? "text-3xl" : size === "md" ? "text-lg" : "text-[15px]")}>{amount}</span>
      {compareAt && <s className="text-sm text-muted">{compareAt}</s>}
    </span>
  );
}
