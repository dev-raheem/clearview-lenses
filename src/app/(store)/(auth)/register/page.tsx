import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/account/auth-shell";
import { Skeleton } from "@/components/ui/misc";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create account", robots: { index: false, follow: false } };

export default function RegisterPage() {
  return (
    <AuthShell eyebrow="Join ClearView" title="Create your account" subtitle="It takes less than a minute.">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <RegisterForm />
      </Suspense>
    </AuthShell>
  );
}
