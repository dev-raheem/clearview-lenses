"use client";

import * as React from "react";
import { CheckCircle2, CircleSlash, Eye, MessageSquareWarning, RotateCcw, UserRoundCheck } from "lucide-react";
import { SubmitButton, useFormAction } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FieldError, FormAlert, NativeSelect, Textarea } from "@/components/ui/form";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import type { ActionResult } from "@/lib/actions/result";
import type { PrescriptionStatus } from "@/generated/prisma/enums";

type FormActionFn = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

type DialogConfig = {
  status: PrescriptionStatus;
  label: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  variant: "primary" | "outline" | "destructive" | "gold";
  needsMessage?: boolean;
  needsConfirm?: boolean;
};

const DIALOGS: DialogConfig[] = [
  {
    status: "VERIFIED",
    label: "Verify",
    title: "Verify prescription",
    description: "Only verify after checking every value against the original prescription. The customer is notified and linked orders move to production.",
    icon: <CheckCircle2 />,
    variant: "primary",
    needsConfirm: true,
  },
  {
    status: "REQUIRES_CORRECTION",
    label: "Request correction",
    title: "Request a correction",
    description: "Use this when a value is missing, unclear or inconsistent. The customer receives your message by email.",
    icon: <MessageSquareWarning />,
    variant: "outline",
    needsMessage: true,
  },
  {
    status: "REJECTED",
    label: "Reject",
    title: "Reject prescription",
    description: "Use this only when the prescription cannot be used (e.g. expired, illegible or not a prescription). The customer receives your message by email.",
    icon: <CircleSlash />,
    variant: "destructive",
    needsMessage: true,
  },
];

function StatusDialog({ config, action }: { config: DialogConfig; action: FormActionFn }) {
  const [open, setOpen] = React.useState(false);
  const { formAction, fieldError } = useFormAction(action, { onSuccess: () => setOpen(false) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={config.variant} size="sm" className="w-full justify-start">
          {config.icon}
          {config.label}
        </Button>
      </DialogTrigger>
      <DialogContent title={config.title} description={config.description}>
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="status" value={config.status} />
          {config.needsConfirm && (
            <div>
              <FormAlert tone="warning">Never guess or infer a value. If anything is unclear, request a correction instead.</FormAlert>
              <Checkbox name="confirmChecked" className="mt-3" label="I have checked SPH, CYL, AXIS, ADD and PD for both eyes against the original prescription." />
              <FieldError>{fieldError("confirmChecked")}</FieldError>
            </div>
          )}
          {config.needsMessage && (
            <Field label="Message to the customer" name={`customerMessage-${config.status}`} error={fieldError("customerMessage")} hint="Be specific and polite. Do not include other customers' data." required>
              {(p) => <Textarea {...p} name="customerMessage" rows={4} maxLength={1000} placeholder="e.g. The axis for the left eye is not readable. Please upload a clearer photo of the full prescription." />}
            </Field>
          )}
          <Field label="Internal note (staff only)" name={`internalNote-${config.status}`} error={fieldError("internalNote")} hint="Optional. Visible only in the verification history.">
            {(p) => <Textarea {...p} name="internalNote" rows={3} maxLength={2000} />}
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <SubmitButton variant={config.variant === "outline" ? "primary" : config.variant}>{config.label}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function QuickStatusButton({ status, label, icon, action }: { status: PrescriptionStatus; label: string; icon: React.ReactNode; action: FormActionFn }) {
  const { formAction } = useFormAction(action);
  return (
    <form action={formAction}>
      <input type="hidden" name="status" value={status} />
      <SubmitButton variant="outline" size="sm" className="w-full justify-start">
        {icon}
        {label}
      </SubmitButton>
    </form>
  );
}

/** Verification actions. Allowed transitions are computed on the server and re-checked there on submit. */
export function RxReviewPanel({ allowed, action }: { allowed: PrescriptionStatus[]; action: FormActionFn }) {
  const dialogs = DIALOGS.filter((d) => allowed.includes(d.status));
  const quick = allowed.includes("UNDER_REVIEW");
  const back = allowed.includes("PENDING");
  if (!dialogs.length && !quick && !back) return <p className="text-sm text-muted">No further status changes are available.</p>;
  return (
    <div className="space-y-2">
      {quick && <QuickStatusButton status="UNDER_REVIEW" label="Mark under review" icon={<Eye />} action={action} />}
      {dialogs.map((d) => (
        <StatusDialog key={d.status} config={d} action={action} />
      ))}
      {back && <QuickStatusButton status="PENDING" label="Move back to pending" icon={<RotateCcw />} action={action} />}
    </div>
  );
}

export function RxNoteForm({ action }: { action: FormActionFn }) {
  const formRef = React.useRef<HTMLFormElement>(null);
  const { formAction, fieldError } = useFormAction(action, { onSuccess: () => formRef.current?.reset() });
  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <Field label="Add internal note" name="rx-note" error={fieldError("note")} hint="Staff only. Do not copy prescription values into notes.">
        {(p) => <Textarea {...p} name="note" rows={3} maxLength={2000} />}
      </Field>
      <div className="flex justify-end">
        <SubmitButton size="sm" variant="outline">
          Add note
        </SubmitButton>
      </div>
    </form>
  );
}

export function RxAssignForm({
  action,
  assignees,
  currentId,
  actorId,
}: {
  action: FormActionFn;
  assignees: { id: string; name: string; roleLabel: string }[];
  currentId: string | null;
  actorId: string;
}) {
  const { formAction } = useFormAction(action);
  const canTakeIt = assignees.some((a) => a.id === actorId) && currentId !== actorId;
  return (
    <div className="space-y-3">
      <form action={formAction} className="flex gap-2">
        <div className="min-w-0 flex-1">
          <NativeSelect name="assigneeId" defaultValue={currentId ?? ""} aria-label="Assign to">
            <option value="">Unassigned</option>
            {assignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.roleLabel}
              </option>
            ))}
          </NativeSelect>
        </div>
        <SubmitButton variant="outline">Save</SubmitButton>
      </form>
      {canTakeIt && (
        <form action={formAction}>
          <input type="hidden" name="assigneeId" value={actorId} />
          <SubmitButton variant="ghost" size="sm">
            <UserRoundCheck /> Assign to me
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
