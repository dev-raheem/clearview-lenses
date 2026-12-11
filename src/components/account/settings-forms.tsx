"use client";

import * as React from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/auth-client";
import { updateProfileAction, type ProfileFormState } from "@/lib/actions/account";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input } from "@/components/ui/form";

export function ProfileForm({ name, email, phone, marketingOptIn }: { name: string; email: string; phone: string | null; marketingOptIn: boolean }) {
  const [state, formAction, pending] = React.useActionState<ProfileFormState, FormData>(updateProfileAction, null);
  const fe = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state && !state.ok && <FormAlert>{state.error}</FormAlert>}
      {state?.ok && <FormAlert tone="success">{state.message ?? "Saved."}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" error={fe("name")} required>
          {(p) => <Input {...p} autoComplete="name" defaultValue={name} maxLength={120} />}
        </Field>
        <Field label="Mobile number" name="phone" error={fe("phone")} hint="Used for delivery and order updates">
          {(p) => <Input {...p} type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={phone ?? ""} maxLength={16} />}
        </Field>
        <Field label="Email" name="email-readonly" hint="Contact us to change the email on your account." className="sm:col-span-2">
          {(p) => <Input {...p} type="email" value={email} readOnly disabled />}
        </Field>
      </div>
      <Checkbox name="marketingOptIn" defaultChecked={marketingOptIn} label="Send me offers and lens care tips by email. You can unsubscribe at any time." />
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Save details
        </Button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const formRef = React.useRef<HTMLFormElement>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const currentPassword = String(fd.get("currentPassword") ?? "");
    const newPassword = String(fd.get("newPassword") ?? "");
    const confirm = String(fd.get("confirmPassword") ?? "");
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.currentPassword = "Enter your current password";
    if (newPassword.length < 8) errs.newPassword = "Use at least 8 characters";
    else if (newPassword.length > 128) errs.newPassword = "Use at most 128 characters";
    else if (newPassword === currentPassword) errs.newPassword = "Choose a password different from your current one";
    if (confirm !== newPassword) errs.confirmPassword = "Passwords do not match";
    setFieldErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;

    setPending(true);
    const { error: err } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
    setPending(false);
    if (err) {
      if (err.status === 429) setError("Too many attempts. Please wait a few minutes and try again.");
      else if (err.status === 400 || err.status === 401) setFieldErrors({ currentPassword: "Your current password is incorrect" });
      else setError("We couldn't change your password. Please try again.");
      return;
    }
    formRef.current?.reset();
    toast.success("Password changed. You've been signed out on your other devices.");
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <FormAlert>{error}</FormAlert>}
      <Field label="Current password" name="currentPassword" error={fieldErrors.currentPassword} required>
        {(p) => <Input {...p} type="password" autoComplete="current-password" maxLength={128} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" name="newPassword" error={fieldErrors.newPassword} hint="At least 8 characters" required>
          {(p) => <Input {...p} type="password" autoComplete="new-password" maxLength={128} />}
        </Field>
        <Field label="Confirm new password" name="confirmPassword" error={fieldErrors.confirmPassword} required>
          {(p) => <Input {...p} type="password" autoComplete="new-password" maxLength={128} />}
        </Field>
      </div>
      <p className="text-[12.5px] text-muted">For your security, changing your password signs you out on all other devices.</p>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Change password
        </Button>
      </div>
    </form>
  );
}
