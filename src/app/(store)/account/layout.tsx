import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountNav } from "@/components/account/account-nav";
import { Skeleton } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { default: "My account", template: "%s · My account · ClearView Lenses" },
  robots: { index: false, follow: false },
};

async function AccountFrame({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="grid gap-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-10">
      <AccountNav user={{ name: user.name, email: user.email }} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-10" aria-busy="true" aria-label="Loading your account">
      <div className="flex gap-2 overflow-hidden lg:flex-col">
        <Skeleton className="hidden h-[74px] lg:block" />
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-28 shrink-0 rounded-full lg:w-full lg:rounded-[var(--radius-md)]" />
        ))}
      </div>
      <div className="space-y-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[70dvh] bg-cream">
      <div className="container-page py-8 sm:py-12">
        <Suspense fallback={<AccountSkeleton />}>
          <AccountFrame>{children}</AccountFrame>
        </Suspense>
      </div>
    </div>
  );
}
