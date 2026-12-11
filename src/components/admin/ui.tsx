import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, PRESCRIPTION_STATUS_LABELS, statusTone } from "@/lib/orders/status";
import type { OrderStatus, PaymentStatus, PrescriptionStatus } from "@/generated/prisma/enums";

export function PageHeader({ title, description, actions, back }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {back && (
          <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink">
            <ChevronLeft className="size-4" /> {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export type Column<T> = {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
};

/** Server-renderable table. Scrolls horizontally on small screens instead of overflowing the page. */
export function DataTable<T>({ columns, rows, rowKey, empty, className }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[var(--radius-lg)] border border-line bg-white", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-cream/60">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("whitespace-nowrap px-4 py-3 text-[11.5px] font-semibold uppercase tracking-wider text-muted", c.align === "right" && "text-right", c.align === "center" && "text-center", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-14 text-center text-sm text-muted">
                  {empty ?? "Nothing here yet."}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={rowKey(row)} className="transition-colors hover:bg-cream/40">
                  {columns.map((c) => (
                    <td key={c.key} className={cn("px-4 py-3 align-middle text-ink-3", c.align === "right" && "text-right", c.align === "center" && "text-center", c.className)}>
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Link-based pagination that preserves the other search params. */
export function Pagination({ page, pageCount, total, basePath, searchParams }: { page: number; pageCount: number; total: number; basePath: string; searchParams: Record<string, string | string[] | undefined> }) {
  if (pageCount <= 1) return <p className="mt-3 text-[13px] text-muted">{total} result{total === 1 ? "" : "s"}</p>;
  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) {
      if (k === "page" || v === undefined) continue;
      if (Array.isArray(v)) v.forEach((x) => params.append(k, x));
      else params.set(k, v);
    }
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-[13px] text-muted">
      <span>
        Page {page} of {pageCount} · {total} results
      </span>
      <div className="flex gap-2">
        <Link aria-disabled={page <= 1} tabIndex={page <= 1 ? -1 : undefined} href={href(Math.max(1, page - 1))} className={cn("inline-flex h-9 items-center gap-1 rounded-[var(--radius-md)] border border-line bg-white px-3 font-medium text-ink hover:border-ink", page <= 1 && "pointer-events-none opacity-40")}>
          <ChevronLeft className="size-4" /> Prev
        </Link>
        <Link aria-disabled={page >= pageCount} tabIndex={page >= pageCount ? -1 : undefined} href={href(Math.min(pageCount, page + 1))} className={cn("inline-flex h-9 items-center gap-1 rounded-[var(--radius-md)] border border-line bg-white px-3 font-medium text-ink hover:border-ink", page >= pageCount && "pointer-events-none opacity-40")}>
          Next <ChevronRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon, tone = "default" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ReactNode; tone?: "default" | "gold" | "warning" }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-lg)] border bg-white p-5", tone === "gold" ? "border-gold/40" : tone === "warning" ? "border-warning/30" : "border-line")}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12.5px] font-medium text-muted">{label}</p>
        {icon && <span className={cn("flex size-9 items-center justify-center rounded-full [&_svg]:size-[18px]", tone === "warning" ? "bg-warning-soft text-warning" : "bg-gold-soft text-gold-deep")}>{icon}</span>}
      </div>
      <p className="mt-2 font-display text-[26px] font-bold leading-none text-ink">{value}</p>
      {hint && <p className="mt-2 text-[12px] text-muted">{hint}</p>}
    </div>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={statusTone(status)}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const tone = status === "PAID" ? "success" : status === "FAILED" ? "danger" : status === "PENDING" ? "warning" : "neutral";
  return <Badge tone={tone}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

export function PrescriptionStatusBadge({ status }: { status: PrescriptionStatus | null }) {
  if (!status) return <Badge tone="warning">Not provided</Badge>;
  const tone = status === "VERIFIED" ? "success" : status === "REJECTED" ? "danger" : status === "REQUIRES_CORRECTION" ? "warning" : status === "UNDER_REVIEW" ? "info" : "neutral";
  return <Badge tone={tone}>{PRESCRIPTION_STATUS_LABELS[status]}</Badge>;
}

export function DetailList({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-line text-sm", className)}>
      {items.map((i) => (
        <div key={i.label} className="flex items-start justify-between gap-4 py-2.5">
          <dt className="text-muted">{i.label}</dt>
          <dd className="text-right font-medium text-ink">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
