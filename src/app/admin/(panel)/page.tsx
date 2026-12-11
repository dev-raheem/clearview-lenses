import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LineChart } from "lucide-react";
import { PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { can, canAny } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/utils";
import { ChartsSkeleton, DashboardCharts, KpiGrid, KpiSkeleton, RecentOrders, SetupChecklist, TableSkeleton, type DashboardAccess } from "./_dashboard/sections";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboardPage() {
  const user = await requireStaff("dashboard:view");
  const access: DashboardAccess = {
    revenue: can(user.role, "reports:view"),
    orders: can(user.role, "orders:read"),
    customers: can(user.role, "customers:read"),
    products: can(user.role, "products:read"),
    prescriptionCount: canAny(user.role, ["prescriptions:status", "prescriptions:read"]),
    prescriptionLink: can(user.role, "prescriptions:read"),
    settings: can(user.role, "settings:write"),
  };
  const firstName = user.name.split(" ")[0] || user.name;

  return (
    <>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={`Store overview for ${formatDate(new Date())}. All figures come from live order records.`}
        actions={
          access.revenue ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/reports">
                <LineChart /> Full reports
              </Link>
            </Button>
          ) : undefined
        }
      />

      {access.settings && (
        <Suspense fallback={null}>
          <SetupChecklist />
        </Suspense>
      )}

      <Suspense fallback={<KpiSkeleton />}>
        <KpiGrid access={access} />
      </Suspense>

      {access.revenue && (
        <div className="mt-6">
          <Suspense fallback={<ChartsSkeleton />}>
            <DashboardCharts />
          </Suspense>
        </div>
      )}

      {access.orders && (
        <div className="mt-8">
          <Suspense fallback={<TableSkeleton />}>
            <RecentOrders />
          </Suspense>
        </div>
      )}
    </>
  );
}
