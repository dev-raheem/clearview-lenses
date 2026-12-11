import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/shell";
import { ADMIN_NAV } from "@/components/admin/nav";
import { requireStaff } from "@/lib/auth/session";
import { can, ROLE_LABELS } from "@/lib/auth/permissions";
import { Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · ClearView Lenses" }, robots: { index: false, follow: false } };

async function AdminFrame({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const nav = ADMIN_NAV.filter((item) => can(user.role, item.permission));
  return (
    <AdminShell user={{ name: user.name, email: user.email, roleLabel: ROLE_LABELS[user.role] }} nav={nav}>
      {children}
    </AdminShell>
  );
}

function AdminSkeleton() {
  return (
    <div className="min-h-dvh bg-cream lg:pl-64">
      <div className="fixed inset-y-0 left-0 hidden w-64 bg-ink lg:block" />
      <div className="h-16 border-b border-line bg-white" />
      <div className="space-y-4 p-8">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}

export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}
