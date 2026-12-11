"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth/auth-client";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { safeNext } from "@/components/account/safe-next";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = React.useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNeedsVerification(null);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setPending(true);
    const { error: signInError } = await authClient.signIn.email({ email, password });
    if (signInError) {
      setPending(false);
      if (signInError.status === 429) setError("Too many sign-in attempts. Please wait a minute and try again.");
      else if (signInError.status === 403) {
        setNeedsVerification(email);
        setError("Please verify your email address first – we've sent you a new verification link.");
      } else setError("Incorrect email or password.");
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert tone={needsVerification ? "warning" : "danger"}>{error}</FormAlert>
      <Field label="Email" name="email">
        {(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" required />}
      </Field>
      <div>
        <Field label="Password" name="password">
          {(p) => <Input {...p} type="password" autoComplete="current-password" required />}
        </Field>
        <div className="mt-2 text-right">
          <Link href="/forgot-password" className="text-[13px] font-medium text-gold-deep underline-offset-2 hover:underline">
            Forgot password?
          </Link>
        </div>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Sign in
      </Button>
      <p className="text-center text-sm text-muted">
        New to ClearView?{" "}
        <Link href={`/register${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-ink underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
