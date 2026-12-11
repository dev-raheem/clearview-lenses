"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { PasswordHint } from "@/components/account/auth-shell";

export function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const linkError = params.get("error");
  const [done, setDone] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  if (linkError || !token) {
    return (
      <div className="space-y-5">
        <FormAlert>This reset link is invalid or has expired. Reset links can be used once and expire after 1 hour.</FormAlert>
        <Button asChild>
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-line bg-cream/60 p-6 text-center" role="status">
        <CheckCircle2 className="mx-auto mb-3 size-10 text-success" />
        <h2 className="text-lg font-bold">Password updated</h2>
        <p className="mt-2 text-sm text-muted">You can now sign in with your new password.</p>
        <Button asChild className="mt-5">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const fd = new FormData(e.currentTarget);
    const newPassword = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    const errs: Record<string, string> = {};
    if (newPassword.length < 8) errs.password = "Use at least 8 characters";
    if (newPassword.length > 128) errs.password = "Use at most 128 characters";
    if (newPassword !== confirm) errs.confirm = "Passwords do not match";
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }
    setPending(true);
    const { error: resetError } = await authClient.resetPassword({ newPassword, token: token! });
    setPending(false);
    if (resetError) {
      setError(resetError.status === 429 ? "Too many attempts. Please wait and try again." : "This reset link is invalid or has expired. Please request a new one.");
      return;
    }
    setDone(true);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert>{error}</FormAlert>
      <Field label="New password" name="password" error={fieldErrors.password} hint={<PasswordHint />} required>
        {(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} />}
      </Field>
      <Field label="Confirm new password" name="confirm" error={fieldErrors.confirm} required>
        {(p) => <Input {...p} type="password" autoComplete="new-password" />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Update password
      </Button>
    </form>
  );
}
