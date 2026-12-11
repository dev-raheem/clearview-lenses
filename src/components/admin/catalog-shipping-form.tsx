"use client";

import { Save } from "lucide-react";
import { RupeeInput, paiseToInput, useCatalogForm } from "@/components/admin/catalog-shared";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";

export type ShippingDefaults = {
  shippingFee: number;
  freeShippingThreshold: number | null;
  serviceLocations: string[];
  serviceablePincodePrefixes: string[];
  codEnabled: boolean;
  codMaxOrderValue: number | null;
};

export function ShippingSettingsForm({ action, defaults }: { action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>; defaults: ShippingDefaults }) {
  const { onSubmit, pending, fieldError } = useCatalogForm(action);
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Shipping fee per order" name="shippingFee" error={fieldError("shippingFee")} hint="0 = free delivery on every order" required>
        {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.shippingFee)} />}
      </Field>
      <Field label="Free shipping above" name="freeShippingThreshold" error={fieldError("freeShippingThreshold")} hint="Order subtotal for free delivery. Blank = no threshold.">
        {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.freeShippingThreshold)} placeholder="No threshold" />}
      </Field>
      <Field label="Service locations" name="serviceLocations" error={fieldError("serviceLocations")} hint="Cities you deliver to, separated by commas. Shown to customers." className="sm:col-span-2" required>
        {(p) => <Textarea {...p} defaultValue={defaults.serviceLocations.join(", ")} rows={2} className="min-h-0" />}
      </Field>
      <Field
        label="Serviceable PIN code prefixes"
        name="serviceablePincodePrefixes"
        error={fieldError("serviceablePincodePrefixes")}
        hint="Comma separated, 1–6 digits each (e.g. 226 covers all Lucknow PIN codes). Leave blank to accept every PIN code."
        className="sm:col-span-2"
      >
        {(p) => <Textarea {...p} defaultValue={defaults.serviceablePincodePrefixes.join(", ")} rows={2} className="min-h-0 font-mono" />}
      </Field>
      <div className="sm:col-span-2">
        <Checkbox name="codEnabled" defaultChecked={defaults.codEnabled} label={<span><span className="font-medium text-ink">Cash on delivery available</span><span className="block text-[12px] text-muted">Customers can choose to pay when the order is delivered.</span></span>} />
      </div>
      <Field label="COD maximum order value" name="codMaxOrderValue" error={fieldError("codMaxOrderValue")} hint="Orders above this must be paid online. Blank = no limit.">
        {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.codMaxOrderValue)} placeholder="No limit" />}
      </Field>
      <div className="flex items-end justify-end sm:col-span-2">
        <Button type="submit" loading={pending}>
          <Save /> Save shipping settings
        </Button>
      </div>
    </form>
  );
}
