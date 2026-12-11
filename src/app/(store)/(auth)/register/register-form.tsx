"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { z } from "zod";
import { authClient } from "@/lib/auth/auth-client";
import { indianMobile } from "@/lib/validation/address";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input } from "@/components/ui/form";
import { safeNext } from "@/components/account/safe-next";
import { PasswordHint } from "@/components/account/auth-shell";

const schema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(120),
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    phone: indianMobile,
    password: z.string().min(8, "Use at least 8 characters").max(128),
    confirm: z.string(),
    marketingOptIn: z.boolean(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const [checkInbox, setCheckInbox] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const fd = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      name: fd.get("name") ?? "",
      email: fd.get("email") ?? "",
      phone: fd.get("phone") ?? "",
      password: fd.get("password") ?? "",
      confirm: fd.get("confirm") ?? "",
      marketingOptIn: fd.get("marketingOptIn") === "on",
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) errs[String(issue.path[0])] ??= issue.message;
      setFieldErrors(errs);
      setError("Please correct the highlighted fields.");
      return;
    }
    const { name, email, phone, password, marketingOptIn } = parsed.data;
    setPending(true);
    // phone & marketingOptIn are server-side additional fields (input: true); role is never accepted from the client.
    const { data, error: signUpError } = await authClient.signUp.email({ name, email, password, phone, marketingOptIn, callbackURL: "/verify-email" });
    setPending(false);
    if (signUpError) {
      if (signUpError.status === 429) setError("Too many attempts. Please wait a minute and try again.");
      else if (signUpError.status === 422 || /exist/i.test(signUpError.message ?? "")) setError("An account with this email already exists. Try signing in instead.");
      else setError(signUpError.message || "We couldn't create your account. Please try again.");
      return;
    }
    if (!data?.token) {
      setCheckInbox(email);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  if (checkInbox) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-line bg-cream/60 p-6 text-center">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-ink text-gold">
          <MailCheck className="size-5" />
        </span>
        <h2 className="text-lg font-bold">Check your inbox</h2>
        <p className="mt-2 text-sm text-muted">
          We sent a verification link to <strong className="text-ink">{checkInbox}</strong>. Open it to activate your account, then sign in.
        </p>
        <Button asChild variant="outline" className="mt-5">
          <Link href={`/login${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`}>Go to sign in</Link>
        </Button>
      </div>
    );
  }

  const fe = (k: string) => fieldErrors[k];

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormAlert>{error}</FormAlert>
      <Field label="Full name" name="name" error={fe("name")} required>
        {(p) => <Input {...p} autoComplete="name" />}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Email" name="email" error={fe("email")} required>
          {(p) => <Input {...p} type="email" inputMode="email" autoComplete="email" />}
        </Field>
        <Field label="Mobile number" name="phone" error={fe("phone")} required hint="For delivery updates">
          {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" placeholder="98xxxxxxxx" />}
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Password" name="password" error={fe("password")} required hint={<PasswordHint />}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} />}
        </Field>
        <Field label="Confirm password" name="confirm" error={fe("confirm")} required>
          {(p) => <Input {...p} type="password" autoComplete="new-password" />}
        </Field>
      </div>
      <Checkbox name="marketingOptIn" label="Send me occasional offers and eye-care tips. You can unsubscribe any time." />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Create account
      </Button>
      <p className="text-center text-[12.5px] text-muted">
        By creating an account you agree to our{" "}
        <Link href="/legal/terms-and-conditions" className="underline underline-offset-2 hover:text-ink">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy-policy" className="underline underline-offset-2 hover:text-ink">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={`/login${next !== "/account" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-ink underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
