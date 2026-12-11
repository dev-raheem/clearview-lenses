"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save, Trash2 } from "lucide-react";
import { ActionButton } from "@/components/admin/client";
import { RupeeInput, paiseToInput, useCatalogForm } from "@/components/admin/catalog-shared";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input, NativeSelect } from "@/components/ui/form";
import { Card, CardHeader } from "@/components/ui/misc";
import type { ActionResult } from "@/lib/actions/result";

export type CouponFormDefaults = {
  code: string;
  description: string;
  discountType: "PERCENT" | "FIXED";
  discountValue: number | null;
  minOrderValue: number;
  maxDiscount: number | null;
  /** datetime-local strings in IST */
  startsAt: string;
  expiresAt: string;
  usageLimit: number | null;
  perUserLimit: number | null;
  isActive: boolean;
};

export function CouponForm({
  action,
  defaults,
  isNew,
  canWrite,
}: {
  action: (prev: ActionResult<{ id: string }> | null, fd: FormData) => Promise<ActionResult<{ id: string }>>;
  defaults: CouponFormDefaults;
  isNew: boolean;
  canWrite: boolean;
}) {
  const router = useRouter();
  const { onSubmit, pending, fieldError, state } = useCatalogForm<{ id: string }>(action, {
    onSuccess: (res) => {
      if (isNew && res.ok && res.data?.id) router.push(`/admin/coupons/${res.data.id}`);
    },
  });
  const [type, setType] = React.useState<"PERCENT" | "FIXED">(defaults.discountType);
  const valueDefault = (t: "PERCENT" | "FIXED") => (defaults.discountType !== t || defaults.discountValue === null ? "" : t === "PERCENT" ? String(defaults.discountValue) : paiseToInput(defaults.discountValue));

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={!canWrite || pending} className="contents">
        {state && !state.ok && state.fieldErrors && Object.keys(state.fieldErrors).length > 0 && (
          <div className="mb-4">
            <FormAlert>{state.error}</FormAlert>
          </div>
        )}
        <Card>
          <CardHeader title="Coupon" description="Discounts are validated and applied on the server at checkout." />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Code" name="code" error={fieldError("code")} hint="Letters, numbers, - and _. Saved in upper case." required>
              {(p) => <Input {...p} defaultValue={defaults.code} maxLength={30} className="font-mono uppercase" autoComplete="off" placeholder="WELCOME10" />}
            </Field>
            <Field label="Internal description" name="description" error={fieldError("description")}>
              {(p) => <Input {...p} defaultValue={defaults.description} maxLength={200} placeholder="New customer welcome offer" />}
            </Field>
            <Field label="Discount type" name="discountType" error={fieldError("discountType")} required>
              {(p) => (
                <NativeSelect {...p} value={type} onChange={(e) => setType(e.target.value as "PERCENT" | "FIXED")}>
                  <option value="PERCENT">Percentage off</option>
                  <option value="FIXED">Fixed amount off (₹)</option>
                </NativeSelect>
              )}
            </Field>
            <Field label={type === "PERCENT" ? "Discount (%)" : "Discount (₹)"} name="discountValue" error={fieldError("discountValue")} hint={type === "PERCENT" ? "1 to 100" : "Amount off the order subtotal"} required>
              {(p) =>
                type === "PERCENT" ? (
                  <Input key="pct" {...p} type="number" min={1} max={100} step={1} defaultValue={valueDefault("PERCENT")} />
                ) : (
                  <RupeeInput key="fixed" {...p} defaultValue={valueDefault("FIXED")} />
                )
              }
            </Field>
            <Field label="Minimum order value" name="minOrderValue" error={fieldError("minOrderValue")} hint="Subtotal required before the coupon applies. 0 = no minimum.">
              {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.minOrderValue)} />}
            </Field>
            {type === "PERCENT" ? (
              <Field label="Maximum discount" name="maxDiscount" error={fieldError("maxDiscount")} hint="Optional cap for percentage coupons">
                {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.maxDiscount)} placeholder="No cap" />}
              </Field>
            ) : (
              <div className="hidden sm:block" />
            )}
            <Field label="Starts (IST)" name="startsAt" error={fieldError("startsAt")} hint="Optional — blank means immediately">
              {(p) => <Input {...p} type="datetime-local" defaultValue={defaults.startsAt} />}
            </Field>
            <Field label="Expires (IST)" name="expiresAt" error={fieldError("expiresAt")} hint="Optional — blank means no expiry">
              {(p) => <Input {...p} type="datetime-local" defaultValue={defaults.expiresAt} />}
            </Field>
            <Field label="Total usage limit" name="usageLimit" error={fieldError("usageLimit")} hint="Optional — blank means unlimited">
              {(p) => <Input {...p} type="number" min={1} step={1} defaultValue={defaults.usageLimit ?? ""} />}
            </Field>
            <Field label="Uses per customer" name="perUserLimit" error={fieldError("perUserLimit")} hint="Optional — blank means unlimited per customer">
              {(p) => <Input {...p} type="number" min={1} max={1000} step={1} defaultValue={defaults.perUserLimit ?? ""} />}
            </Field>
            <div className="sm:col-span-2">
              <Checkbox name="isActive" defaultChecked={defaults.isActive} label="Active — customers can apply this code" />
            </div>
          </div>
          {canWrite && (
            <div className="flex justify-end gap-2 border-t border-line px-5 py-4">
              <Button type="button" variant="outline" onClick={() => router.push("/admin/coupons")}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                <Save /> {isNew ? "Create coupon" : "Save coupon"}
              </Button>
            </div>
          )}
        </Card>
      </fieldset>
    </form>
  );
}

export function CouponDeleteButton({ action, redeemed, code }: { action: () => Promise<ActionResult<{ deactivated: boolean }>>; redeemed: boolean; code: string }) {
  const router = useRouter();
  return (
    <ActionButton
      variant={redeemed ? "outline" : "destructive"}
      size="sm"
      action={action}
      onDone={redeemed ? undefined : () => router.push("/admin/coupons")}
      confirm={{
        title: redeemed ? `Deactivate ${code}?` : `Delete ${code}?`,
        description: redeemed ? "This coupon has been used on orders, so it will be deactivated instead of deleted." : "This cannot be undone.",
        confirmLabel: redeemed ? "Deactivate" : "Delete coupon",
        destructive: true,
      }}
    >
      <Trash2 /> {redeemed ? "Deactivate coupon" : "Delete coupon"}
    </ActionButton>
  );
}
