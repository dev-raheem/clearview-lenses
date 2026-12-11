import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Pencil, Plus, Power, PowerOff } from "lucide-react";
import { ActionButton, FilterBar } from "@/components/admin/client";
import { DataTable, PageHeader, Pagination, type Column } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { formatINR } from "@/lib/money";
import { couponState, listCoupons } from "@/lib/services/admin/coupons";
import { formatDateTime } from "@/lib/utils";
import { setCouponActive } from "./actions";

export const metadata: Metadata = { title: "Coupons & Discounts" };

type Row = Awaited<ReturnType<typeof listCoupons>>["items"][number];

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CouponsPage(props: PageProps<"/admin/coupons">) {
  const user = await requireStaff("coupons:read");
  const sp = await props.searchParams;
  const canWrite = can(user.role, "coupons:write");
  const q = one(sp.q)?.trim().slice(0, 60) || undefined;
  const status = one(sp.status);
  const { items, total, page, pageCount, now } = await listCoupons({ q, status, page: parseInt(one(sp.page) ?? "1", 10) || 1 });

  const columns: Column<Row>[] = [
    {
      key: "code",
      header: "Code",
      cell: (c) => (
        <div className="min-w-[140px]">
          <Link href={`/admin/coupons/${c.id}`} className="font-mono font-semibold text-ink hover:underline">
            {c.code}
          </Link>
          {c.description && <p className="line-clamp-1 max-w-[220px] text-[12px] text-muted">{c.description}</p>}
        </div>
      ),
    },
    { key: "discount", header: "Discount", cell: (c) => <span className="whitespace-nowrap font-medium text-ink">{c.discountType === "PERCENT" ? `${c.discountValue}% off` : `${formatINR(c.discountValue)} off`}</span> },
    { key: "min", header: "Min. order", align: "right", cell: (c) => (c.minOrderValue > 0 ? formatINR(c.minOrderValue) : "—") },
    { key: "max", header: "Max. discount", align: "right", cell: (c) => (c.maxDiscount !== null ? formatINR(c.maxDiscount) : "—") },
    {
      key: "validity",
      header: "Valid",
      cell: (c) => (
        <div className="whitespace-nowrap text-[12.5px]">
          <p>From {c.startsAt ? formatDateTime(c.startsAt) : "now"}</p>
          <p className="text-muted">Until {c.expiresAt ? formatDateTime(c.expiresAt) : "no expiry"}</p>
        </div>
      ),
    },
    { key: "used", header: "Used", align: "right", cell: (c) => <span className="whitespace-nowrap tabular-nums">{c.usedCount}{c.usageLimit !== null ? ` / ${c.usageLimit}` : ""}</span> },
    { key: "perUser", header: "Per customer", align: "right", cell: (c) => c.perUserLimit ?? "∞" },
    {
      key: "status",
      header: "Status",
      cell: (c) => {
        const s = couponState(c, now);
        return <Badge tone={s.tone}>{s.label}</Badge>;
      },
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (c) => (
        <div className="flex justify-end gap-1">
          {canWrite && (
            <ActionButton size="icon-sm" variant="ghost" action={setCouponActive.bind(null, c.id, !c.isActive)} aria-label={c.isActive ? `Deactivate ${c.code}` : `Activate ${c.code}`} title={c.isActive ? "Deactivate" : "Activate"}>
              {c.isActive ? <PowerOff /> : <Power />}
            </ActionButton>
          )}
          <Link href={`/admin/coupons/${c.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`${canWrite ? "Edit" : "View"} ${c.code}`} title={canWrite ? "Edit" : "View"}>
            <Pencil />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Coupons & Discounts"
        description="Discount codes customers can apply at checkout. Times are shown in IST."
        actions={
          canWrite && (
            <Link href="/admin/coupons/new" className={buttonVariants({ size: "sm" })}>
              <Plus /> New coupon
            </Link>
          )
        }
      />
      <Suspense>
        <FilterBar
          searchPlaceholder="Search by code or description…"
          filters={[
            {
              name: "status",
              label: "Status",
              options: [
                { value: "active", label: "Active & not expired" },
                { value: "inactive", label: "Inactive" },
                { value: "expired", label: "Expired" },
              ],
            },
          ]}
        />
      </Suspense>
      <DataTable columns={columns} rows={items} rowKey={(c) => c.id} empty={q || status ? "No coupons match these filters." : "No coupons yet."} />
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/coupons" searchParams={sp} />
    </>
  );
}
