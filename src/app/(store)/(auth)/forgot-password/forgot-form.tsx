"use client";

import * as React from "react";
import { MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";

export function ForgotPasswordForm() {
  const [sent, setSent] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setPending(true);
    const { error: reqError } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setPending(false);
    if (reqError?.status === 429) {
      setError("Too many requests. Please wait a few minutes and try again.");
      return;
    }
    // Same message whether or not the account exists – prevents account enumeration.
    setSent(true);
  }

  if (sent) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-line bg-cream/60 p-6 text-center" role="status">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-ink text-gold">
          <MailCheck className="size-5" />
        </span>
        <h2 className="text-lg font-bold">Check your email</h2>
        <p className="mt-2 text-sm text-muted">If an account exists for that address, a password reset link is on its way. The link expires in 1 hour.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert>{error}</FormAlert>
      <Field label="Email" name="email">
        {(p) => <Input {...p} type="email" inputMode="email" autoComplete="email" required />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Send reset link
      </Button>
    </form>
  );
}
