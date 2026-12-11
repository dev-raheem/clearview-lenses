"use client";

import * as React from "react";
import { Check, ExternalLink, PackageSearch } from "lucide-react";
import { trackOrderAction } from "@/lib/actions/store";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { cn, formatDateTime } from "@/lib/utils";

const RX_LABELS: Record<string, string> = {
  PENDING: "Prescription received",
  UNDER_REVIEW: "Prescription under review",
  VERIFIED: "Prescription verified",
  REQUIRES_CORRECTION: "Prescription needs correction",
  REJECTED: "Prescription rejected",
};

export function TrackOrderClient({ initialOrderNumber = "" }: { initialOrderNumber?: string }) {
  const [state, action, pending] = React.useActionState(trackOrderAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  const order = state?.ok ? state.data : null;

  return (
    <div className="space-y-8">
      <form action={action} className="grid gap-4 rounded-[var(--radius-xl)] border border-line bg-white p-6 sm:grid-cols-[1fr_1fr_auto] sm:items-start" noValidate>
        <Field label="Order number" name="orderNumber" error={err("orderNumber")} required>
          {(p) => <Input {...p} defaultValue={initialOrderNumber} placeholder="e.g. CV261210-AB2CD" autoCapitalize="characters" />}
        </Field>
        <Field label="Email or mobile used at checkout" name="contact" error={err("contact")} required>
          {(p) => <Input {...p} autoComplete="email" />}
        </Field>
        <Button type="submit" loading={pending} className="sm:mt-[26px]">
          Track order
        </Button>
      </form>

      {state && !state.ok && !state.fieldErrors && <FormAlert>{state.error}</FormAlert>}

      {order && (
        <section aria-live="polite" className="rounded-[var(--radius-xl)] border border-line bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs text-muted">Order</p>
              <h2 className="font-display text-2xl font-extrabold">{order.orderNumber}</h2>
              <p className="mt-1 text-sm text-muted">Placed {formatDateTime(order.createdAt)}</p>
            </div>
            <span className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-gold">{order.statusLabel}</span>
          </div>

          <ul className="mt-6 space-y-2 border-t border-line pt-5 text-sm">
            {order.items.map((i, idx) => (
              <li key={idx} className="flex flex-wrap justify-between gap-2">
                <span className="text-ink">
                  {i.name} × {i.quantity}
                </span>
                <span className="text-muted">{i.prescriptionStatus ? RX_LABELS[i.prescriptionStatus] ?? i.prescriptionStatus : "Prescription not added yet"}</span>
              </li>
            ))}
          </ul>

          {order.shipment && (order.shipment.trackingNumber || order.shipment.trackingUrl) && (
            <div className="mt-5 rounded-[var(--radius-md)] bg-cream p-4 text-sm">
              <p className="font-semibold text-ink">Shipment</p>
              <p className="mt-1 text-ink-3">
                {order.shipment.carrier ?? "Courier"}
                {order.shipment.trackingNumber ? ` · ${order.shipment.trackingNumber}` : ""}
              </p>
              {order.shipment.trackingUrl && /^https:\/\//.test(order.shipment.trackingUrl) && (
                <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-2">
                  Track with courier <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          )}

          <ol className="mt-6 space-y-0">
            {order.history.map((h, i) => {
              const last = i === order.history.length - 1;
              return (
                <li key={`${h.status}-${h.at}`} className="relative flex gap-4 pb-5 last:pb-0">
                  {!last && <span aria-hidden className="absolute left-[11px] top-6 h-[calc(100%-12px)] w-px bg-line" />}
                  <span className={cn("relative flex size-6 shrink-0 items-center justify-center rounded-full", last ? "bg-gold text-ink" : "bg-ink text-gold")}>
                    <Check className="size-3.5" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ink">{h.label}</span>
                    <span className="block text-xs text-muted">{formatDateTime(h.at)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {!state && (
        <div className="flex items-center gap-4 rounded-[var(--radius-xl)] bg-cream p-6 text-sm text-muted">
          <PackageSearch className="size-8 shrink-0 text-gold-deep" />
          Your order number is in your confirmation email. Signed-in customers can also see all orders in their account.
        </div>
      )}
    </div>
  );
}
