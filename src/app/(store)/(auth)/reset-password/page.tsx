import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/account/auth-shell";
import { Skeleton } from "@/components/ui/misc";
import { ResetPasswordForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false } };

export default function ResetPasswordPage() {
  return (
    <AuthShell eyebrow="Account help" title="Choose a new password" subtitle="For your security, you'll be signed out of other devices.">
      <Suspense fallback={<Skeleton className="h-60" />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
