"use client";

import * as React from "react";
import { Check, Copy, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { SubmitButton, useFormAction } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, NativeSelect } from "@/components/ui/form";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import type { ActionResult } from "@/lib/actions/result";

type RoleOption = { value: string; label: string; description: string };

export function InviteStaffDialog({ action, roles }: { action: (prev: ActionResult<{ manualUrl: string | null }> | null, fd: FormData) => Promise<ActionResult<{ manualUrl: string | null }>>; roles: RoleOption[] }) {
  const [open, setOpen] = React.useState(false);
  const [manualUrl, setManualUrl] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [role, setRole] = React.useState(roles.find((r) => r.value === "ORDER_MANAGER")?.value ?? roles[0]?.value ?? "");
  const { formAction, fieldError } = useFormAction(action, {
    onSuccess: (res) => {
      const url = res.ok ? (res.data?.manualUrl ?? null) : null;
      if (url) setManualUrl(url);
      else setOpen(false);
    },
  });

  async function copy() {
    if (!manualUrl) return;
    try {
      await navigator.clipboard.writeText(manualUrl);
      setCopied(true);
      toast.success("Link copied");
    } catch {
      toast.error("Copy failed – select the link and copy it manually.");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setManualUrl(null);
          setCopied(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Invite staff
        </Button>
      </DialogTrigger>
      <DialogContent title="Invite a staff member" description="They receive a one-time link valid for 72 hours to set their name and password.">
        {manualUrl ? (
          <div className="space-y-4">
            <FormAlert tone="warning">Email delivery isn’t configured, so the invitation could not be emailed. Share this one-time link with the person through a private channel. It won’t be shown again.</FormAlert>
            <div className="flex gap-2">
              <Input readOnly value={manualUrl} onFocus={(e) => e.currentTarget.select()} className="font-mono text-[12.5px]" aria-label="Invitation link" />
              <Button type="button" variant="outline" onClick={copy}>
                {copied ? <Check /> : <Copy />} Copy
              </Button>
            </div>
            <div className="flex justify-end">
              <DialogClose asChild>
                <Button type="button">Done</Button>
              </DialogClose>
            </div>
          </div>
        ) : (
          <form action={formAction} className="space-y-4">
            <Field label="Work email" name="email" error={fieldError("email")} required>
              {(p) => <Input {...p} type="email" autoComplete="off" maxLength={120} required />}
            </Field>
            <Field label="Role" name="role" error={fieldError("role")} hint={roles.find((r) => r.value === role)?.description}>
              {(p) => (
                <NativeSelect {...p} value={role} onChange={(e) => setRole(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <SubmitButton>Send invitation</SubmitButton>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Inline role editor. The Save button appears only when the selection changes. */
export function RoleForm({ action, current, roles, label }: { action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>; current: string; roles: RoleOption[]; label: string }) {
  const [value, setValue] = React.useState(current);
  const { formAction } = useFormAction(action);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <div className="w-48">
        <NativeSelect name="role" value={value} onChange={(e) => setValue(e.target.value)} aria-label={label} className="h-9 text-sm">
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {value !== current && (
        <SubmitButton size="sm" variant="outline">
          Save
        </SubmitButton>
      )}
    </form>
  );
}
