"use client";

import * as React from "react";
import { Banknote, CreditCard, Lock, MapPin } from "lucide-react";
import { placeOrderAction } from "@/lib/actions/checkout";
import { INDIAN_STATES } from "@/lib/validation/address";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input, NativeSelect, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export type CheckoutAddress = { id: string; label: string | null; fullName: string; phone: string; line1: string; line2: string | null; landmark: string | null; city: string; state: string; pincode: string; isDefault: boolean };

type Props = {
  idempotencyKey: string;
  email: string;
  name: string;
  phone: string;
  addresses: CheckoutAddress[];
  payment: { online: boolean; cod: boolean; codNote: string | null; onlineNote: string | null };
  serviceableNote: string;
  total: string;
};

const EMPTY = { fullName: "", phone: "", line1: "", line2: "", landmark: "", city: "Lucknow", state: "Uttar Pradesh", pincode: "" };

export function CheckoutForm({ idempotencyKey, email, name, phone, addresses, payment, serviceableNote, total }: Props) {
  const [state, action, pending] = React.useActionState(placeOrderAction, null);
  const initial = addresses.find((a) => a.isDefault) ?? addresses[0] ?? null;
  const [selected, setSelected] = React.useState<string>(initial?.id ?? "new");
  const [values, setValues] = React.useState(() =>
    initial
      ? { fullName: initial.fullName, phone: initial.phone, line1: initial.line1, line2: initial.line2 ?? "", landmark: initial.landmark ?? "", city: initial.city, state: initial.state, pincode: initial.pincode }
      : { ...EMPTY, fullName: name, phone },
  );
  const [method, setMethod] = React.useState<"RAZORPAY" | "COD" | null>(payment.online ? "RAZORPAY" : payment.cod ? "COD" : null);

  function pick(id: string) {
    setSelected(id);
    const a = addresses.find((x) => x.id === id);
    setValues(a ? { fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2 ?? "", landmark: a.landmark ?? "", city: a.city, state: a.state, pincode: a.pincode } : { ...EMPTY, fullName: name, phone });
  }

  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={action} className="space-y-8" noValidate>
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}

      <section aria-labelledby="ship-heading" className="rounded-[var(--radius-xl)] border border-line bg-white p-5 sm:p-7">
        <h2 id="ship-heading" className="flex items-center gap-2 font-display text-lg font-bold">
          <MapPin className="size-5 text-gold-deep" /> Delivery address
        </h2>
        <p className="mt-1 text-xs text-muted">{serviceableNote}</p>

        {addresses.length > 0 && (
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Saved addresses">
            {addresses.map((a) => (
              <label key={a.id} className={cn("cursor-pointer rounded-[var(--radius-md)] border p-3.5 text-sm transition", selected === a.id ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong")}>
                <input type="radio" name="addressChoice" className="sr-only" checked={selected === a.id} onChange={() => pick(a.id)} />
                <span className="font-semibold text-ink">
                  {a.label || a.fullName}
                  {a.isDefault && <span className="ml-2 text-[11px] font-medium text-gold-deep">Default</span>}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted">
                  {a.line1}
                  {a.line2 ? `, ${a.line2}` : ""}, {a.city} {a.pincode}
                </span>
              </label>
            ))}
            <label className={cn("flex cursor-pointer items-center rounded-[var(--radius-md)] border border-dashed p-3.5 text-sm font-medium transition", selected === "new" ? "border-ink" : "border-line-strong hover:border-ink")}>
              <input type="radio" name="addressChoice" className="sr-only" checked={selected === "new"} onChange={() => pick("new")} />+ Use a new address
            </label>
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="fullName" error={err("fullName")} required>
            {(p) => <Input {...p} value={values.fullName} onChange={set("fullName")} autoComplete="name" />}
          </Field>
          <Field label="Mobile number" name="phone" error={err("phone")} required hint="For delivery updates">
            {(p) => <Input {...p} type="tel" inputMode="tel" value={values.phone} onChange={set("phone")} autoComplete="tel" placeholder="10-digit mobile" />}
          </Field>
          <Field label="House / flat, street" name="line1" error={err("line1")} required className="sm:col-span-2">
            {(p) => <Input {...p} value={values.line1} onChange={set("line1")} autoComplete="address-line1" />}
          </Field>
          <Field label="Area / locality (optional)" name="line2" error={err("line2")}>
            {(p) => <Input {...p} value={values.line2} onChange={set("line2")} autoComplete="address-line2" />}
          </Field>
          <Field label="Landmark (optional)" name="landmark" error={err("landmark")}>
            {(p) => <Input {...p} value={values.landmark} onChange={set("landmark")} />}
          </Field>
          <Field label="City" name="city" error={err("city")} required>
            {(p) => <Input {...p} value={values.city} onChange={set("city")} autoComplete="address-level2" />}
          </Field>
          <Field label="PIN code" name="pincode" error={err("pincode")} required>
            {(p) => <Input {...p} inputMode="numeric" maxLength={6} value={values.pincode} onChange={set("pincode")} autoComplete="postal-code" />}
          </Field>
          <Field label="State" name="state" error={err("state")} required>
            {(p) => (
              <NativeSelect {...p} value={values.state} onChange={set("state")} autoComplete="address-level1">
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Email for order updates" name="email" error={err("email")} required>
            {(p) => <Input {...p} type="email" defaultValue={email} autoComplete="email" />}
          </Field>
        </div>
        {selected === "new" && <Checkbox name="saveAddress" defaultChecked={addresses.length < 10} label="Save this address to my account" className="mt-5" />}
      </section>

      <section aria-labelledby="pay-heading" className="rounded-[var(--radius-xl)] border border-line bg-white p-5 sm:p-7">
        <h2 id="pay-heading" className="flex items-center gap-2 font-display text-lg font-bold">
          <Lock className="size-5 text-gold-deep" /> Payment
        </h2>
        <div className="mt-5 grid gap-3" role="radiogroup" aria-label="Payment method">
          {payment.online && (
            <label className={cn("flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-4 transition", method === "RAZORPAY" ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong")}>
              <input type="radio" name="paymentMethod" value="RAZORPAY" checked={method === "RAZORPAY"} onChange={() => setMethod("RAZORPAY")} className="mt-1 size-4 accent-[var(--color-ink)]" />
              <CreditCard className="mt-0.5 size-5 text-ink-3" />
              <span>
                <span className="block text-sm font-semibold text-ink">Pay online – UPI, cards, netbanking, wallets</span>
                <span className="block text-xs text-muted">Secure payment via Razorpay. {payment.onlineNote}</span>
              </span>
            </label>
          )}
          {payment.cod && (
            <label className={cn("flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-4 transition", method === "COD" ? "border-ink shadow-[0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong")}>
              <input type="radio" name="paymentMethod" value="COD" checked={method === "COD"} onChange={() => setMethod("COD")} className="mt-1 size-4 accent-[var(--color-ink)]" />
              <Banknote className="mt-0.5 size-5 text-ink-3" />
              <span>
                <span className="block text-sm font-semibold text-ink">Cash on Delivery</span>
                <span className="block text-xs text-muted">{payment.codNote ?? "Pay in cash or UPI when your lenses are delivered."}</span>
              </span>
            </label>
          )}
          {!payment.online && !payment.cod && <FormAlert tone="warning">No payment method is available for this order right now. Please contact us to complete your order.</FormAlert>}
          {err("paymentMethod") && <p className="text-xs text-danger">Please choose a payment method.</p>}
        </div>
        <div className="mt-6">
          <Field label="Order notes (optional)" name="customerNotes" error={err("customerNotes")} hint="Delivery instructions, preferred time, etc. Please don't include prescription values.">
            {(p) => <Textarea {...p} rows={2} maxLength={500} />}
          </Field>
        </div>
      </section>

      <Button type="submit" size="lg" variant="gold" className="w-full" loading={pending} disabled={!method} data-testid="place-order">
        {method === "RAZORPAY" ? `Continue to pay ${total}` : `Place order · ${total}`}
      </Button>
      <p className="text-center text-xs text-muted">By placing your order you agree to our terms and privacy policy. Prices are recalculated on our server before your order is created.</p>
    </form>
  );
}
