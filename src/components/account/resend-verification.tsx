"use client";

import * as React from "react";
import { MailWarning } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/auth-client";
import { Button, type ButtonProps } from "@/components/ui/button";

export function ResendVerificationButton({ email, callbackURL = "/account?verified=1", children, ...props }: { email: string; callbackURL?: string } & Omit<ButtonProps, "onClick">) {
  const [pending, setPending] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  async function resend() {
    setPending(true);
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL });
    setPending(false);
    if (error) {
      toast.error(error.status === 429 ? "Please wait a few minutes before requesting another email." : "We couldn't send the email. Please try again.");
      return;
    }
    setSent(true);
    toast.success("Verification email sent – check your inbox.");
  }
  return (
    <Button type="button" onClick={resend} loading={pending} disabled={sent} {...props}>
      {sent ? "Email sent" : (children ?? "Resend verification email")}
    </Button>
  );
}

export function VerifyEmailBanner({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-warning/25 bg-warning-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between" role="status">
      <div className="flex items-start gap-3">
        <MailWarning className="mt-0.5 size-5 shrink-0 text-warning" />
        <div>
          <p className="text-sm font-semibold text-ink">Please verify your email address</p>
          <p className="text-[13px] text-ink-3">We use it to send order updates and prescription notifications to {email}.</p>
        </div>
      </div>
      <ResendVerificationButton email={email} variant="outline" size="sm" />
    </div>
  );
}
