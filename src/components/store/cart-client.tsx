"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { FileText, Minus, Plus, Tag, Trash2, Upload, X } from "lucide-react";
import { applyCouponAction, removeCartItemAction, removeCouponAction, setCartPrescriptionAction, updateCartConfigAction, updateCartQuantityAction } from "@/lib/actions/cart";
import type { ActionResult } from "@/lib/actions/result";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { PrescriptionForm, type PrescriptionDefaults } from "@/components/shared/prescription-form";
import { cn } from "@/lib/utils";

function useRun() {
  const [pending, start] = React.useTransition();
  const run = React.useCallback((fn: () => Promise<ActionResult>, success?: string) => {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error);
      else if (success || res.message) toast.success(success ?? res.message!);
    });
  }, []);
  return { pending, run };
}

export function QuantityControl({ itemId, quantity, max = 10 }: { itemId: string; quantity: number; max?: number }) {
  const { pending, run } = useRun();
  return (
    <div className={cn("flex h-10 items-center rounded-full border border-line", pending && "opacity-60")} role="group" aria-label="Quantity">
      <button type="button" className="flex size-10 items-center justify-center disabled:opacity-30" disabled={pending || quantity <= 1} onClick={() => run(() => updateCartQuantityAction(itemId, quantity - 1))} aria-label="Decrease quantity">
        <Minus className="size-3.5" />
      </button>
      <span className="w-7 text-center text-sm font-semibold tabular-nums" data-testid="line-qty">
        {quantity}
      </span>
      <button type="button" className="flex size-10 items-center justify-center disabled:opacity-30" disabled={pending || quantity >= max} onClick={() => run(() => updateCartQuantityAction(itemId, quantity + 1))} aria-label="Increase quantity">
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

export function RemoveButton({ itemId }: { itemId: string }) {
  const { pending, run } = useRun();
  return (
    <button type="button" onClick={() => run(() => removeCartItemAction(itemId))} disabled={pending} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-danger disabled:opacity-50" aria-label="Remove from cart">
      <Trash2 className="size-3.5" /> Remove
    </button>
  );
}

export function ConfigSelect({ itemId, kind, value, options, otherValue }: { itemId: string; kind: "INDEX" | "COATING"; value: string | null; otherValue: string | null; options: { id: string; label: string }[] }) {
  const { pending, run } = useRun();
  if (options.length <= 1) return null;
  return (
    <label className="block">
      <span className="sr-only">{kind === "INDEX" ? "Lens index" : "Coating"}</span>
      <select
        value={value ?? ""}
        disabled={pending}
        onChange={(e) =>
          run(() =>
            updateCartConfigAction(itemId, kind === "INDEX" ? { indexOptionId: e.target.value, coatingOptionId: otherValue } : { indexOptionId: otherValue, coatingOptionId: e.target.value }),
          )
        }
        className="h-8 max-w-full rounded-full border border-line bg-white px-2.5 text-xs text-ink-3 focus:border-ink focus:outline-none disabled:opacity-60"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PrescriptionPicker({
  itemId,
  current,
  saved,
  signedIn,
  defaults,
}: {
  itemId: string;
  current: { id: string; reference: string; statusLabel: string } | null;
  saved: { id: string; label: string }[];
  signedIn: boolean;
  defaults?: PrescriptionDefaults;
}) {
  const { pending, run } = useRun();
  const [open, setOpen] = React.useState(false);

  if (!signedIn) {
    return (
      <p className="text-xs text-muted">
        <Link href="/login?next=/cart" className="font-semibold text-ink underline underline-offset-2">
          Sign in
        </Link>{" "}
        to attach a prescription, or add it after ordering.
      </p>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-60")}>
      {current ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success">
          <FileText className="size-3.5" /> {current.reference} · {current.statusLabel}
          <button type="button" onClick={() => run(() => setCartPrescriptionAction(itemId, null))} aria-label="Detach prescription" className="ml-0.5 rounded-full p-0.5 hover:bg-success/10">
            <X className="size-3" />
          </button>
        </span>
      ) : (
        <>
          {saved.length > 0 && (
            <select
              defaultValue=""
              disabled={pending}
              onChange={(e) => e.target.value && run(() => setCartPrescriptionAction(itemId, e.target.value))}
              className="h-8 max-w-[220px] rounded-full border border-line bg-white px-2.5 text-xs text-ink-3"
              aria-label="Attach a saved prescription"
            >
              <option value="">Attach saved prescription…</option>
              {saved.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => setOpen(true)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 text-xs font-medium text-ink-3 hover:border-ink hover:text-ink">
            <Upload className="size-3.5" /> Upload new
          </button>
          <span className="text-[11px] text-muted">or add after ordering</span>
        </>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add your prescription" description="Upload a photo/PDF or type in your power. An optician verifies it before production." className="max-w-2xl">
          <PrescriptionForm
            defaults={defaults}
            submitLabel="Save & attach"
            onSaved={(rx) => {
              setOpen(false);
              run(() => setCartPrescriptionAction(itemId, rx.id), "Prescription attached");
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CouponForm({ applied }: { applied: { code: string; ok: boolean; message: string } | null }) {
  const { pending, run } = useRun();
  const [code, setCode] = React.useState("");
  if (applied) {
    return (
      <div className={cn("flex items-center justify-between gap-2 rounded-[var(--radius-md)] border px-3 py-2.5 text-sm", applied.ok ? "border-success/25 bg-success-soft text-success" : "border-danger/25 bg-danger-soft text-danger")}>
        <span className="flex items-center gap-2">
          <Tag className="size-4" /> <span className="font-semibold">{applied.code}</span> {applied.ok ? "applied" : `– ${applied.message}`}
        </span>
        <button type="button" disabled={pending} onClick={() => run(() => removeCouponAction())} className="text-xs font-semibold underline underline-offset-2">
          Remove
        </button>
      </div>
    );
  }
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim()) run(() => applyCouponAction(code));
      }}
    >
      <label htmlFor="coupon" className="sr-only">
        Coupon code
      </label>
      <input
        id="coupon"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="Coupon code"
        autoComplete="off"
        className="h-10 min-w-0 flex-1 rounded-[var(--radius-md)] border border-line bg-white px-3 text-sm uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal focus:border-ink focus:outline-none"
      />
      <Button type="submit" variant="outline" size="sm" className="h-10" loading={pending}>
        Apply
      </Button>
    </form>
  );
}
