"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { ActionButton, SubmitButton, useFormAction } from "@/components/admin/client";
import { Field, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";
import { addCustomerNoteAction } from "../actions";

export function CustomerNoteForm({ customerId }: { customerId: string }) {
  const [body, setBody] = React.useState("");
  const { formAction, fieldError } = useFormAction(addCustomerNoteAction, { onSuccess: () => setBody("") });
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="customerId" value={customerId} />
      <Field label="Add a support note" name="body" error={fieldError("body")} hint="Visible to staff only. Never record prescription values or payment details here.">
        {(p) => <Textarea {...p} value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={2000} placeholder="e.g. Prefers a call after 5 pm" />}
      </Field>
      <SubmitButton size="sm" variant="outline" disabled={body.trim().length < 2}>
        Add note
      </SubmitButton>
    </form>
  );
}

export function DeleteNoteButton({ action }: { action: () => Promise<ActionResult> }) {
  return (
    <ActionButton
      action={action}
      size="icon-sm"
      variant="ghost"
      aria-label="Delete note"
      className="text-muted hover:text-danger"
      confirm={{ title: "Delete this note?", description: "The note is removed for all staff. The deletion is recorded in the audit log.", confirmLabel: "Delete", destructive: true }}
      successMessage="Note deleted"
    >
      <Trash2 />
    </ActionButton>
  );
}
