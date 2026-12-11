import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { AuthShell } from "@/components/account/auth-shell";
import { ResendVerificationButton } from "@/components/account/resend-verification";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Verify email", robots: { index: false, follow: false } };

async function VerifyStatus({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  const user = await getCurrentUser();

  if (user?.emailVerified && !error) {
    return (
      <div className="text-center" role="status">
        <CheckCircle2 className="mx-auto mb-4 size-12 text-success" />
        <h2 className="text-xl font-bold">Your email is verified</h2>
        <p className="mt-2 text-sm text-muted">Thank you – your account is fully active.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/account">Go to my account</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/lenses">Shop lenses</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (error) {
    const expired = /expired/i.test(error);
    return (
      <div className="text-center" role="alert">
        <XCircle className="mx-auto mb-4 size-12 text-danger" />
        <h2 className="text-xl font-bold">{expired ? "This link has expired" : "This verification link is not valid"}</h2>
        <p className="mt-2 text-sm text-muted">Verification links can be used once and expire after 1 hour.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {user ? (
            <ResendVerificationButton email={user.email} callbackURL="/verify-email" />
          ) : (
            <Button asChild>
              <Link href="/login?next=/account">Sign in to request a new link</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (user && !user.emailVerified) {
    return (
      <div className="text-center">
        <h2 className="text-xl font-bold">Verify your email</h2>
        <p className="mt-2 text-sm text-muted">Open the link we sent to {user.email}. Didn&apos;t get it?</p>
        <div className="mt-6 flex justify-center">
          <ResendVerificationButton email={user.email} callbackURL="/verify-email" />
        </div>
      </div>
    );
  }

  return (
    <div className="text-center" role="status">
      <CheckCircle2 className="mx-auto mb-4 size-12 text-success" />
      <h2 className="text-xl font-bold">Email confirmed</h2>
      <p className="mt-2 text-sm text-muted">You can now sign in to your account.</p>
      <Button asChild className="mt-6">
        <Link href="/login">Sign in</Link>
      </Button>
    </div>
  );
}

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <AuthShell eyebrow="Account" title="Email verification">
      <Suspense fallback={<Skeleton className="h-48" />}>
        <VerifyStatus searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
