"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormAlert, Label, NativeSelect } from "@/components/ui/form";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import { attachPrescriptionAction, cancelOrderAction } from "@/lib/actions/account";

export type AttachOption = { id: string; label: string };

export function AttachPrescription({ orderNumber, itemId, options, newHref, replacing = false }: { orderNumber: string; itemId: string; options: AttachOption[]; newHref: string; replacing?: boolean }) {
  const [prescriptionId, setPrescriptionId] = React.useState(options[0]?.id ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const selectId = `attach-${itemId}`;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!prescriptionId) return;
    setError(null);
    startTransition(async () => {
      const res = await attachPrescriptionAction({ orderNumber, itemId, prescriptionId });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(res.message ?? "Prescription attached.");
    });
  }

  return (
    <div className="mt-3 rounded-[var(--radius-md)] border border-dashed border-line-strong bg-cream/60 p-3.5">
      <p className="mb-2.5 text-[13px] font-semibold text-ink">{replacing ? "Replace the prescription for this item" : "Add the prescription for this item"}</p>
      {options.length > 0 ? (
        <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor={selectId} className="sr-only">
              Choose a saved prescription
            </Label>
            <NativeSelect id={selectId} value={prescriptionId} onChange={(e) => setPrescriptionId(e.target.value)} className="h-10 text-sm">
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <Button type="submit" size="sm" className="h-10" loading={pending} disabled={!prescriptionId}>
            Attach
          </Button>
          <Button asChild variant="outline" size="sm" className="h-10">
            <Link href={newHref}>
              <Plus aria-hidden /> New
            </Link>
          </Button>
        </form>
      ) : (
        <Button asChild size="sm">
          <Link href={newHref}>
            <Plus aria-hidden /> Add prescription
          </Link>
        </Button>
      )}
      {error && (
        <div className="mt-2.5">
          <FormAlert>{error}</FormAlert>
        </div>
      )}
    </div>
  );
}

export function CancelOrderButton({ orderNumber, paidOnline }: { orderNumber: string; paidOnline: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await cancelOrderAction({ orderNumber });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast.success(res.message ?? "Order cancelled.");
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !pending && setOpen(v)}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="text-danger hover:border-danger/40">
          Cancel order
        </Button>
      </DialogTrigger>
      <DialogContent title={`Cancel order ${orderNumber}?`} description="This cannot be undone.">
        <div className="space-y-4">
          {paidOnline ? (
            <FormAlert tone="info">You paid online, so your refund will be issued to the original payment method once the cancellation is processed.</FormAlert>
          ) : (
            <p className="text-sm text-ink-3">No payment has been collected for this order, so there is nothing to refund.</p>
          )}
          {error && <FormAlert>{error}</FormAlert>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="ghost" disabled={pending}>
                Keep order
              </Button>
            </DialogClose>
            <Button variant="destructive" onClick={confirm} loading={pending}>
              Yes, cancel order
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
