"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { checkStaffAccess } from "./actions";

export function AdminLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = React.useState<string | null>(params.get("error") === "not_staff" ? "This account does not have admin access." : null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const fd = new FormData(e.currentTarget);
    const { error: signInError } = await authClient.signIn.email({ email: String(fd.get("email")), password: String(fd.get("password")) });
    if (signInError) {
      setPending(false);
      setError(signInError.status === 429 ? "Too many attempts. Please wait a minute and try again." : "Invalid email or password.");
      return;
    }
    const access = await checkStaffAccess();
    if (!access.ok) {
      await authClient.signOut();
      setPending(false);
      setError("This account does not have admin access.");
      return;
    }
    router.replace("/admin");
    router.refresh();
  }

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8">
        <span className="mb-5 flex size-11 items-center justify-center rounded-full bg-ink text-gold">
          <LockKeyhole className="size-5" />
        </span>
        <h2 className="text-2xl font-bold">Staff sign in</h2>
        <p className="mt-1 text-sm text-muted">Use the account your administrator invited.</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormAlert>{error}</FormAlert>
        <Field label="Email" name="email">
          {(p) => <Input {...p} type="email" autoComplete="username" required />}
        </Field>
        <Field label="Password" name="password">
          {(p) => <Input {...p} type="password" autoComplete="current-password" required />}
        </Field>
        <Button type="submit" className="w-full" size="lg" loading={pending}>
          Sign in
        </Button>
      </form>
    </div>
  );
}
