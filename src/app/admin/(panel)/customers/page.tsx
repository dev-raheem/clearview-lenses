import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DataTable, PageHeader, Pagination } from "@/components/admin/ui";
import { FilterBar } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Badge, Skeleton } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { listCustomers, parseCustomerFilters, type CustomerFilters } from "@/lib/services/admin/customers";
import { formatINR } from "@/lib/money";
import { formatDate, initials, maskEmail, maskPhone } from "@/lib/utils";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const user = await requireStaff("customers:read");
  const sp = await searchParams;
  const filters = parseCustomerFilters(sp);
  const pii = can(user.role, "customers:pii");

  return (
    <>
      <PageHeader title="Customers" description="Registered customer accounts with their order history and lifetime spend." />
      <Suspense fallback={<Skeleton className="mb-4 h-11" />}>
        <FilterBar
          searchPlaceholder={pii ? "Search name, email or phone" : "Search name"}
          filters={[
            {
              name: "active",
              label: "Account",
              options: [
                { value: "yes", label: "Active" },
                { value: "no", label: "Deactivated" },
              ],
            },
          ]}
        />
      </Suspense>
      <Suspense key={JSON.stringify(filters)} fallback={<Skeleton className="h-[480px] rounded-[var(--radius-lg)]" />}>
        <CustomersTable filters={filters} pii={pii} searchParams={sp} />
      </Suspense>
    </>
  );
}

async function CustomersTable({ filters, pii, searchParams }: { filters: CustomerFilters; pii: boolean; searchParams: Record<string, string | string[] | undefined> }) {
  const { rows, total, page, pageCount } = await listCustomers(filters, { includeContactSearch: pii });
  return (
    <>
      <DataTable
        rows={rows}
        rowKey={(c) => c.id}
        empty={filters.q || filters.active !== undefined ? "No customers match these filters." : "No customers have registered yet."}
        columns={[
          {
            key: "name",
            header: "Customer",
            cell: (c) => (
              <Link href={`/admin/customers/${c.id}`} className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-gold" aria-hidden>
                  {initials(c.name)}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-ink hover:underline">{c.name}</span>
                  <span className="block truncate text-[12px] text-muted">{pii ? c.email : maskEmail(c.email)}</span>
                </span>
              </Link>
            ),
          },
          { key: "phone", header: "Phone", cell: (c) => (c.phone ? (pii ? c.phone : maskPhone(c.phone)) : <span className="text-muted">—</span>) },
          { key: "orders", header: "Orders", align: "right", cell: (c) => <span className="tabular-nums">{c._count.orders}</span> },
          { key: "spent", header: "Total spent", align: "right", cell: (c) => <span className="font-semibold tabular-nums text-ink">{formatINR(c.totalSpent)}</span> },
          { key: "joined", header: "Joined", cell: (c) => <span className="whitespace-nowrap">{formatDate(c.createdAt)}</span> },
          { key: "login", header: "Last login", cell: (c) => <span className="whitespace-nowrap">{c.lastLoginAt ? formatDate(c.lastLoginAt) : <span className="text-muted">Never</span>}</span> },
          { key: "state", header: "Account", cell: (c) => (c.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Deactivated</Badge>) },
          {
            key: "view",
            header: <span className="sr-only">Open</span>,
            align: "right",
            cell: (c) => (
              <Button asChild size="sm" variant="ghost">
                <Link href={`/admin/customers/${c.id}`} aria-label={`Open ${c.name}`}>
                  Open <ArrowRight />
                </Link>
              </Button>
            ),
          },
        ]}
      />
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/customers" searchParams={searchParams} />
    </>
  );
}
