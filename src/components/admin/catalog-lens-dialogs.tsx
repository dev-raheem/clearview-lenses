"use client";

import * as React from "react";
import { SubmitButton } from "@/components/admin/client";
import { CatalogFormDialog, RupeeInput, paiseToInput, useCatalogForm } from "@/components/admin/catalog-shared";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, NativeSelect, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";

type SaveAction = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;
type Choice = { value: string; label: string };

// ───────────── Lens option ─────────────

export type LensOptionDefaults = {
  id: string;
  kind: "INDEX" | "COATING";
  code: string;
  name: string;
  description: string;
  indexValue: number | null;
  defaultPriceDelta: number;
  isActive: boolean;
  sortOrder: number;
};

export function LensOptionDialog({ action, option }: { action: SaveAction; option?: LensOptionDefaults }) {
  return (
    <CatalogFormDialog
      mode={option ? "edit" : "create"}
      title={option ? `Edit ${option.name}` : "Add lens option"}
      description="Index options set lens thickness; coatings add protection. Surcharges are added to the product price."
      triggerLabel={option ? `Edit ${option.name}` : "Add lens option"}
    >
      {(close) => <LensOptionForm action={action} defaults={option} onSaved={close} />}
    </CatalogFormDialog>
  );
}

function LensOptionForm({ action, defaults, onSaved }: { action: SaveAction; defaults?: LensOptionDefaults; onSaved: () => void }) {
  const { onSubmit, pending, fieldError } = useCatalogForm(action, { onSuccess: onSaved });
  const [kind, setKind] = React.useState<"INDEX" | "COATING">(defaults?.kind ?? "INDEX");
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Type" name="kind" error={fieldError("kind")} hint={defaults ? "The type cannot be changed after creation." : undefined} required>
        {(p) => (
          <NativeSelect {...p} value={kind} onChange={(e) => setKind(e.target.value as "INDEX" | "COATING")} disabled={!!defaults}>
            <option value="INDEX">Lens index (thickness)</option>
            <option value="COATING">Coating</option>
          </NativeSelect>
        )}
      </Field>
      <Field label="Code" name="code" error={fieldError("code")} hint="Internal code, e.g. 1.67 or BLUE_CUT" required>
        {(p) => <Input {...p} defaultValue={defaults?.code ?? ""} maxLength={30} className="uppercase" autoComplete="off" />}
      </Field>
      <Field label="Display name" name="name" error={fieldError("name")} className="sm:col-span-2" required>
        {(p) => <Input {...p} defaultValue={defaults?.name ?? ""} maxLength={60} placeholder={kind === "INDEX" ? "1.67 High Index" : "Blue Light Filter"} />}
      </Field>
      <Field label="Description" name="description" error={fieldError("description")} className="sm:col-span-2" hint="Shown to customers in the lens configurator">
        {(p) => <Textarea {...p} defaultValue={defaults?.description ?? ""} maxLength={240} rows={2} className="min-h-0" />}
      </Field>
      {kind === "INDEX" && (
        <Field label="Refractive index" name="indexValue" error={fieldError("indexValue")} hint="Between 1.40 and 2.00" required>
          {(p) => <Input {...p} type="number" step={0.01} min={1.4} max={2} inputMode="decimal" defaultValue={defaults?.indexValue ?? ""} />}
        </Field>
      )}
      <Field label="Default surcharge" name="defaultPriceDelta" error={fieldError("defaultPriceDelta")} hint="Per pair. 0 = included. Products can override it.">
        {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults?.defaultPriceDelta ?? 0)} />}
      </Field>
      <Field label="Sort order" name="sortOrder" error={fieldError("sortOrder")} hint="Lower numbers appear first">
        {(p) => <Input {...p} type="number" min={0} max={9999} step={1} defaultValue={defaults?.sortOrder ?? 0} />}
      </Field>
      <div className="flex items-end pb-3">
        <Checkbox name="isActive" defaultChecked={defaults?.isActive ?? true} label="Active (customers can choose it)" />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onSaved}>
          Cancel
        </Button>
        <SubmitButton loading={pending}>{defaults ? "Save option" : "Create option"}</SubmitButton>
      </div>
    </form>
  );
}

// ───────────── Pricing rule ─────────────

export type PricingRuleDefaults = {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
  priority: number;
  brandId: string | null;
  lensType: string | null;
  lensOptionId: string | null;
  minAbsSph: number | null;
  minAbsCyl: number | null;
  adjustmentType: "FIXED" | "PERCENT";
  adjustmentValue: number;
  requiresQuote: boolean;
};

export function PricingRuleDialog({ action, rule, brands, lensTypes, lensOptions }: { action: SaveAction; rule?: PricingRuleDefaults; brands: Choice[]; lensTypes: Choice[]; lensOptions: Choice[] }) {
  return (
    <CatalogFormDialog
      mode={rule ? "edit" : "create"}
      title={rule ? `Edit rule: ${rule.name}` : "Add pricing rule"}
      description="A rule applies when every condition you set matches. Leave a condition empty to match anything."
      triggerLabel={rule ? `Edit ${rule.name}` : "Add pricing rule"}
    >
      {(close) => <PricingRuleForm action={action} defaults={rule} onSaved={close} brands={brands} lensTypes={lensTypes} lensOptions={lensOptions} />}
    </CatalogFormDialog>
  );
}

function PricingRuleForm({ action, defaults, onSaved, brands, lensTypes, lensOptions }: { action: SaveAction; defaults?: PricingRuleDefaults; onSaved: () => void; brands: Choice[]; lensTypes: Choice[]; lensOptions: Choice[] }) {
  const { onSubmit, pending, fieldError } = useCatalogForm(action, { onSuccess: onSaved });
  const [type, setType] = React.useState<"FIXED" | "PERCENT">(defaults?.adjustmentType ?? "FIXED");
  const initialValue = defaults ? (defaults.adjustmentType === "PERCENT" ? String(defaults.adjustmentValue) : paiseToInput(defaults.adjustmentValue)) : "";
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label="Rule name" name="name" error={fieldError("name")} className="sm:col-span-2" hint="Shown to customers as a line in the price breakdown" required>
        {(p) => <Input {...p} defaultValue={defaults?.name ?? ""} maxLength={120} placeholder="High power surcharge" />}
      </Field>
      <Field label="Internal note" name="description" error={fieldError("description")} className="sm:col-span-2">
        {(p) => <Textarea {...p} defaultValue={defaults?.description ?? ""} maxLength={300} rows={2} className="min-h-0" />}
      </Field>

      <fieldset className="grid gap-4 rounded-[var(--radius-md)] border border-line p-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="px-1 text-[12px] font-semibold uppercase tracking-wider text-muted">Conditions</legend>
        <Field label="Brand" name="brandId" error={fieldError("brandId")}>
          {(p) => (
            <NativeSelect {...p} defaultValue={defaults?.brandId ?? ""}>
              <option value="">Any brand</option>
              {brands.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Lens type" name="lensType" error={fieldError("lensType")}>
          {(p) => (
            <NativeSelect {...p} defaultValue={defaults?.lensType ?? ""}>
              <option value="">Any lens type</option>
              {lensTypes.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Selected lens option" name="lensOptionId" error={fieldError("lensOptionId")} className="sm:col-span-2">
          {(p) => (
            <NativeSelect {...p} defaultValue={defaults?.lensOptionId ?? ""}>
              <option value="">Any option</option>
              {lensOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Min |SPH| (either eye)" name="minAbsSph" error={fieldError("minAbsSph")} hint="e.g. 6 matches −6.00 and stronger">
          {(p) => <Input {...p} type="number" min={0} max={30} step={0.25} inputMode="decimal" defaultValue={defaults?.minAbsSph ?? ""} />}
        </Field>
        <Field label="Min |CYL| (either eye)" name="minAbsCyl" error={fieldError("minAbsCyl")} hint="Power conditions apply once a prescription is known">
          {(p) => <Input {...p} type="number" min={0} max={10} step={0.25} inputMode="decimal" defaultValue={defaults?.minAbsCyl ?? ""} />}
        </Field>
      </fieldset>

      <Field label="Adjustment type" name="adjustmentType" error={fieldError("adjustmentType")} required>
        {(p) => (
          <NativeSelect {...p} value={type} onChange={(e) => setType(e.target.value as "FIXED" | "PERCENT")}>
            <option value="FIXED">Fixed amount (₹)</option>
            <option value="PERCENT">Percentage (%)</option>
          </NativeSelect>
        )}
      </Field>
      <Field
        label={type === "PERCENT" ? "Adjustment (%)" : "Adjustment (₹)"}
        name="adjustmentValue"
        error={fieldError("adjustmentValue")}
        hint={type === "PERCENT" ? "Whole number, −100 to 100. Negative = discount." : "Per pair. Negative = discount."}
        required
      >
        {(p) =>
          type === "PERCENT" ? (
            <Input key="pct" {...p} type="number" step={1} min={-100} max={100} defaultValue={defaults?.adjustmentType === "PERCENT" ? initialValue : ""} />
          ) : (
            <RupeeInput key="fixed" {...p} defaultValue={defaults?.adjustmentType === "FIXED" ? initialValue : ""} />
          )
        }
      </Field>
      <Field label="Priority" name="priority" error={fieldError("priority")} hint="Higher priority rules are listed first">
        {(p) => <Input {...p} type="number" step={1} min={-1000} max={1000} defaultValue={defaults?.priority ?? 0} />}
      </Field>
      <div className="flex flex-col justify-end gap-2.5 pb-3">
        <Checkbox name="isActive" defaultChecked={defaults?.isActive ?? true} label="Active" />
        <Checkbox name="requiresQuote" defaultChecked={defaults?.requiresQuote ?? false} label="Requires price confirmation by our team" />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onSaved}>
          Cancel
        </Button>
        <SubmitButton loading={pending}>{defaults ? "Save rule" : "Create rule"}</SubmitButton>
      </div>
    </form>
  );
}
