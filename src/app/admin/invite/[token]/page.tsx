import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LinkIcon } from "lucide-react";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";
import { lookupInvitation } from "@/lib/services/admin/staff";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { acceptInviteAction } from "./actions";
import { InviteForm } from "./invite-form";

// The token is a credential: keep it out of search indexes and Referer headers.
export const metadata: Metadata = { title: "Accept staff invitation", robots: { index: false, follow: false }, referrer: "no-referrer" };

const MESSAGES = {
  invalid: { title: "This invitation link isn’t valid", body: "Check that you opened the complete link from your invitation email." },
  expired: { title: "This invitation has expired", body: "Invitations are valid for 72 hours. Ask your administrator to send a new one." },
  used: { title: "This invitation has already been used", body: "If you set up your account, sign in with your email and password." },
  revoked: { title: "This invitation was withdrawn", body: "Contact your administrator if you still need access." },
} as const;

async function InviteContent({ params }: { params: PageProps<"/admin/invite/[token]">["params"] }) {
  const { token } = await params;
  const lookup = await lookupInvitation(token);
  if (lookup.status !== "valid") {
    const m = MESSAGES[lookup.status];
    return (
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto mb-5 flex size-11 items-center justify-center rounded-full bg-ink text-gold">
          <LinkIcon className="size-5" />
        </span>
        <h2 className="text-2xl font-bold">{m.title}</h2>
        <p className="mt-2 text-sm text-muted">{m.body}</p>
        <Button asChild variant="outline" className="mt-6">
          <Link href="/admin/login">Go to staff sign in</Link>
        </Button>
      </div>
    );
  }
  return <InviteForm action={acceptInviteAction.bind(null, token)} email={lookup.email} roleLabel={ROLE_LABELS[lookup.role]} expiresAt={formatDateTime(lookup.expiresAt)} />;
}

function FormSkeleton() {
  return (
    <div className="w-full max-w-sm space-y-4">
      <Skeleton className="size-11 rounded-full" />
      <Skeleton className="h-8 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="mt-6 h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-12" />
    </div>
  );
}

export default function AcceptInvitePage({ params }: PageProps<"/admin/invite/[token]">) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_40%,rgba(216,180,90,0.18),transparent_55%)]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-full border border-gold/60 text-xs font-bold text-gold">CV</span>
            <span className="text-sm font-bold tracking-[0.16em] text-white">
              CLEARVIEW <span className="font-light text-gold">LENSES</span>
            </span>
          </div>
          <div>
            <p className="eyebrow text-gold">Staff invitation</p>
            <h1 className="mt-3 max-w-md text-4xl font-bold leading-tight text-white">Welcome to the team.</h1>
            <p className="mt-4 max-w-md text-white/60">Create your password to access the admin console. Your access is limited to the role your administrator assigned.</p>
          </div>
          <p className="text-xs text-white/35">Invitation links are single-use. All sign-ins are logged.</p>
        </div>
      </div>
      <div className="flex items-center justify-center bg-cream px-4 py-12">
        <Suspense fallback={<FormSkeleton />}>
          <InviteContent params={params} />
        </Suspense>
      </div>
    </main>
  );
}
