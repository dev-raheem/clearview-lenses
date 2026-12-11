"use client";

import * as React from "react";
import { CircleCheck } from "lucide-react";
import { submitEnquiryAction } from "@/lib/actions/store";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Textarea } from "@/components/ui/form";

export function EnquiryForm({
  type,
  defaults,
  hidden = {},
  onDone,
  messageLabel = "Anything we should know? (optional)",
  submitLabel,
}: {
  type: "QUOTE" | "CALLBACK" | "CONTACT";
  defaults?: { name?: string; phone?: string; email?: string };
  hidden?: Record<string, string>;
  onDone?: () => void;
  messageLabel?: string;
  submitLabel?: string;
}) {
  const [state, action, pending] = React.useActionState(submitEnquiryAction, null);

  if (state?.ok) {
    return (
      <div className="py-4 text-center" role="status">
        <CircleCheck className="mx-auto size-10 text-success" />
        <p className="mt-3 font-display text-lg font-bold">Request received</p>
        <p className="mt-1 text-sm text-muted">{state.message}</p>
        {onDone && (
          <Button type="button" variant="outline" className="mt-5" onClick={onDone}>
            Close
          </Button>
        )}
      </div>
    );
  }

  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="type" value={type} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {state && !state.ok && !state.fieldErrors && <FormAlert>{state.error}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" name="name" error={err("name")} required>
          {(p) => <Input {...p} name="name" defaultValue={defaults?.name} autoComplete="name" required />}
        </Field>
        <Field label="Mobile number" name="phone" error={err("phone")} required>
          {(p) => <Input {...p} name="phone" type="tel" inputMode="tel" defaultValue={defaults?.phone ?? ""} autoComplete="tel" placeholder="10-digit mobile" required />}
        </Field>
      </div>
      <Field label="Email (optional)" name="email" error={err("email")}>
        {(p) => <Input {...p} name="email" type="email" defaultValue={defaults?.email} autoComplete="email" />}
      </Field>
      <Field label={messageLabel} name="message" error={err("message")} hint="Please don't type prescription values here – upload them securely instead.">
        {(p) => <Textarea {...p} name="message" rows={3} maxLength={1000} />}
      </Field>
      <Button type="submit" className="w-full" loading={pending}>
        {submitLabel ?? (type === "QUOTE" ? "Request price confirmation" : type === "CALLBACK" ? "Request a callback" : "Send message")}
      </Button>
    </form>
  );
}
