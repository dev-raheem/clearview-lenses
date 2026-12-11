import * as React from "react";
import { cn } from "@/lib/utils";

const fieldBase =
  "w-full rounded-[var(--radius-md)] border border-line-strong bg-white px-3.5 text-[15px] text-ink placeholder:text-muted/80 transition-colors focus:border-ink focus:outline-none focus:ring-2 focus:ring-gold/30 disabled:cursor-not-allowed disabled:bg-cream disabled:text-muted aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/20";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldBase, "h-11", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(fieldBase, "min-h-24 py-2.5 leading-relaxed", className)} {...props} />;
}

export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select className={cn(fieldBase, "h-11 appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("mb-1.5 block text-[13px] font-semibold text-ink", className)} {...props} />;
}

export function FieldError({ children, id }: { children?: React.ReactNode; id?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-[13px] text-danger">
      {children}
    </p>
  );
}

export function FieldHint({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-1.5 text-[12.5px] text-muted">{children}</p>;
}

type FieldProps = {
  label: React.ReactNode;
  name: string;
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  required?: boolean;
  children: (props: { id: string; name: string; "aria-invalid"?: boolean; "aria-describedby"?: string; required?: boolean }) => React.ReactNode;
};

/** Accessible field wrapper: wires label, error and aria attributes. */
export function Field({ label, name, error, hint, className, required, children }: FieldProps) {
  const id = `f-${name.replace(/[^\w-]/g, "-")}`;
  const errorId = `${id}-error`;
  return (
    <div className={className}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="ml-0.5 text-gold-deep">*</span>}
      </Label>
      {children({ id, name, "aria-invalid": error ? true : undefined, "aria-describedby": error ? errorId : undefined, required })}
      {error ? <FieldError id={errorId}>{error}</FieldError> : <FieldHint>{hint}</FieldHint>}
    </div>
  );
}

export function Checkbox({ className, label, ...props }: React.ComponentProps<"input"> & { label?: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm text-ink-3", className)}>
      <input type="checkbox" className="mt-0.5 size-[18px] shrink-0 cursor-pointer rounded border-line-strong accent-ink" {...props} />
      {label && <span className="leading-snug">{label}</span>}
    </label>
  );
}

export function FormAlert({ tone = "danger", children }: { tone?: "danger" | "success" | "info" | "warning"; children?: React.ReactNode }) {
  if (!children) return null;
  const tones = {
    danger: "border-danger/20 bg-danger-soft text-danger",
    success: "border-success/20 bg-success-soft text-success",
    info: "border-info/20 bg-info-soft text-info",
    warning: "border-warning/20 bg-warning-soft text-warning",
  };
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-[var(--radius-md)] border px-4 py-3 text-sm", tones[tone])}>
      {children}
    </div>
  );
}
