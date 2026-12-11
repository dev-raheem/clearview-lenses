"use client";

import * as React from "react";
import { useFormAction, SubmitButton } from "@/components/admin/client";
import { Field, FormAlert, Input, NativeSelect, Textarea } from "@/components/ui/form";
import { changeStatusAction, addOrderNoteAction, updateTrackingAction } from "../actions";

export function StatusForm({ orderId, options, hasTracking }: { orderId: string; options: { value: string; label: string }[]; hasTracking: boolean }) {
  const [to, setTo] = React.useState("");
  const [note, setNote] = React.useState("");
  const { formAction, fieldError, state } = useFormAction(changeStatusAction, {
    onSuccess: () => {
      setTo("");
      setNote("");
    },
  });

  if (options.length === 0) {
    return <p className="text-sm text-muted">This order is in a final state. No further status changes are possible.</p>;
  }
  const destructive = to === "CANCELLED" || to === "REFUNDED" || to === "RETURNED";
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="orderId" value={orderId} />
      <Field label="Move order to" name="to" error={fieldError("to")} required>
        {(p) => (
          <NativeSelect {...p} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="" disabled>
              Choose the next status…
            </option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {to === "SHIPPED" && !hasTracking && <FormAlert tone="info">Save the courier and tracking number first so the shipping email includes them.</FormAlert>}
      {destructive && <FormAlert tone="warning">The customer is notified by email. Refunds for online payments must also be issued in the Razorpay dashboard.</FormAlert>}
      <Field label="Note (optional)" name="note" error={fieldError("note")} hint="Saved in the status history. Cancellation notes are included in the customer email.">
        {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />}
      </Field>
      {state && !state.ok && !state.fieldErrors && <FormAlert>{state.error}</FormAlert>}
      <SubmitButton size="sm" variant={destructive ? "destructive" : "primary"} disabled={!to}>
        Update status
      </SubmitButton>
    </form>
  );
}

export function OrderNoteForm({ orderId }: { orderId: string }) {
  const [body, setBody] = React.useState("");
  const { formAction, fieldError } = useFormAction(addOrderNoteAction, { onSuccess: () => setBody("") });
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="orderId" value={orderId} />
      <Field label="Add an internal note" name="body" error={fieldError("body")} hint="Visible to staff only. Do not record prescription values here.">
        {(p) => <Textarea {...p} value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={2000} placeholder="e.g. Customer asked to deliver after 6 pm" />}
      </Field>
      <SubmitButton size="sm" variant="outline" disabled={body.trim().length < 2}>
        Add note
      </SubmitButton>
    </form>
  );
}

export function TrackingForm({ orderId, initial }: { orderId: string; initial: { carrier: string; trackingNumber: string; trackingUrl: string } }) {
  const [values, setValues] = React.useState(initial);
  const { formAction, fieldError } = useFormAction(updateTrackingAction);
  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: e.target.value }));
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Courier" name="carrier" error={fieldError("carrier")}>
          {(p) => <Input {...p} value={values.carrier} onChange={set("carrier")} maxLength={80} placeholder="e.g. Blue Dart" autoComplete="off" />}
        </Field>
        <Field label="Tracking number" name="trackingNumber" error={fieldError("trackingNumber")}>
          {(p) => <Input {...p} value={values.trackingNumber} onChange={set("trackingNumber")} maxLength={80} autoComplete="off" />}
        </Field>
      </div>
      <Field label="Tracking link" name="trackingUrl" error={fieldError("trackingUrl")} hint="Full https:// link from the courier, shown to the customer.">
        {(p) => <Input {...p} type="url" inputMode="url" value={values.trackingUrl} onChange={set("trackingUrl")} maxLength={500} placeholder="https://" autoComplete="off" />}
      </Field>
      <SubmitButton size="sm" variant="outline">
        Save tracking
      </SubmitButton>
    </form>
  );
}
