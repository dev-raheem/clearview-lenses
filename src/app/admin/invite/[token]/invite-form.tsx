"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { SubmitButton, useFormAction } from "@/components/admin/client";
import { Field, FormAlert, Input } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";

export function InviteForm({ action, email, roleLabel, expiresAt }: { action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>; email: string; roleLabel: string; expiresAt: string }) {
  const router = useRouter();
  const [show, setShow] = React.useState(false);
  const [password, setPassword] = React.useState("");
  const { state, formAction, fieldError } = useFormAction(action, { onSuccess: () => router.replace("/admin/login") });

  return (
    <div className="w-full max-w-sm">
      <div className="mb-8">
        <span className="mb-5 flex size-11 items-center justify-center rounded-full bg-ink text-gold">
          <KeyRound className="size-5" />
        </span>
        <h2 className="text-2xl font-bold">Set up your staff account</h2>
        <p className="mt-1 text-sm text-muted">
          You’ve been invited as <strong className="text-ink">{roleLabel}</strong>. This link expires {expiresAt}.
        </p>
      </div>
      <form action={formAction} className="space-y-4" noValidate>
        {state && !state.ok && !state.fieldErrors && <FormAlert>{state.error}</FormAlert>}
        <Field label="Email" name="invite-email" hint="Your sign-in email. Ask your administrator if this is wrong.">
          {(p) => <Input {...p} name={undefined} value={email} readOnly autoComplete="username" className="bg-cream" />}
        </Field>
        <Field label="Full name" name="name" error={fieldError("name")} required>
          {(p) => <Input {...p} autoComplete="name" maxLength={80} required />}
        </Field>
        <Field label="Password" name="password" error={fieldError("password")} hint={`At least 12 characters · ${password.length}/12`} required>
          {(p) => (
            <div className="relative">
              <Input {...p} type={show ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} className="pr-11" required />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          )}
        </Field>
        <Field label="Confirm password" name="confirmPassword" error={fieldError("confirmPassword")} required>
          {(p) => <Input {...p} type={show ? "text" : "password"} autoComplete="new-password" maxLength={128} required />}
        </Field>
        <SubmitButton className="w-full" size="lg">
          Create account
        </SubmitButton>
        <p className="text-center text-[12px] text-muted">Use a unique password. A password manager is recommended.</p>
      </form>
    </div>
  );
}
