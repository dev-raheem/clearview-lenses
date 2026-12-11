import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { DataTable, OrderStatusBadge, PageHeader, Pagination, PaymentStatusBadge, PrescriptionStatusBadge, type Column } from "@/components/admin/ui";
import { FilterBar } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { listOrders, parseOrderFilters, type OrderFilters } from "@/lib/services/admin/orders";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/orders/status";
import { formatINR } from "@/lib/money";
import { formatDate, formatDateTime, maskPhone } from "@/lib/utils";
import type { PrescriptionStatus } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Orders" };

const RX_RANK: Record<PrescriptionStatus, number> = { REJECTED: 1, REQUIRES_CORRECTION: 1, PENDING: 2, UNDER_REVIEW: 3, VERIFIED: 4 };

/** The least-advanced prescription across an order's items (null = at least one item has none yet). */
function orderRxStatus(items: { prescription: { status: PrescriptionStatus } | null }[]): PrescriptionStatus | null {
  let worst: PrescriptionStatus | null | undefined;
  for (const item of items) {
    const s = item.prescription?.status ?? null;
    if (s === null) return null;
    if (worst === undefined || worst === null || RX_RANK[s] < RX_RANK[worst]) worst = s;
  }
  return worst ?? null;
}

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const user = await requireStaff("orders:read");
  const sp = await searchParams;
  const filters = parseOrderFilters(sp);
  const pii = can(user.role, "customers:pii");

  return (
    <>
      <PageHeader title="Orders" description="Every order, newest first. Open an order to update its status, tracking and notes." />
      <Suspense fallback={<Skeleton className="mb-4 h-11" />}>
        <FilterBar
          searchPlaceholder={pii ? "Search order number, customer name, phone or email" : "Search order number or customer name"}
          filters={[
            { name: "status", label: "Status", options: Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => ({ value, label })) },
            { name: "paymentStatus", label: "Payment", options: Object.entries(PAYMENT_STATUS_LABELS).map(([value, label]) => ({ value, label })) },
            {
              name: "paymentMethod",
              label: "Method",
              options: [
                { value: "RAZORPAY", label: "Online (Razorpay)" },
                { value: "COD", label: "Cash on Delivery" },
              ],
            },
          ]}
        />
      </Suspense>
      <Suspense key={JSON.stringify(filters)} fallback={<Skeleton className="h-[480px] rounded-[var(--radius-lg)]" />}>
        <OrdersTable filters={filters} pii={pii} searchParams={sp} />
      </Suspense>
    </>
  );
}

async function OrdersTable({ filters, pii, searchParams }: { filters: OrderFilters; pii: boolean; searchParams: Record<string, string | string[] | undefined> }) {
  const { rows, total, page, pageCount } = await listOrders(filters, { includeContactSearch: pii });
  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: "order",
      header: "Order",
      cell: (o) => (
        <div>
          <Link href={`/admin/orders/${o.id}`} className="font-semibold text-ink hover:underline">
            {o.orderNumber}
          </Link>
          <p className="text-[12px] text-muted" title={formatDateTime(o.createdAt)}>
            {formatDate(o.createdAt)}
          </p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (o) => (
        <div>
          <p className="font-medium text-ink">{o.shipName}</p>
          <p className="text-[12px] text-muted">
            {pii ? o.shipPhone : maskPhone(o.shipPhone)} · {o.shipCity}
          </p>
        </div>
      ),
    },
    {
      key: "items",
      header: "Items",
      cell: (o) => (
        <span className="block max-w-[220px] truncate" title={o.items.map((i) => i.productName).join(", ")}>
          {o.items[0]?.productName ?? "—"}
          {o.items.length > 1 && <span className="text-muted"> +{o.items.length - 1} more</span>}
        </span>
      ),
    },
    { key: "rx", header: "Prescription", cell: (o) => <PrescriptionStatusBadge status={orderRxStatus(o.items)} /> },
    { key: "total", header: "Amount", align: "right", cell: (o) => <span className="font-semibold tabular-nums text-ink">{formatINR(o.total)}</span> },
    {
      key: "payment",
      header: "Payment",
      cell: (o) => (
        <span className="inline-flex items-center gap-1.5">
          <PaymentStatusBadge status={o.paymentStatus} />
          <span className="text-[11.5px] text-muted">{o.paymentMethod === "COD" ? "COD" : "Online"}</span>
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} /> },
    {
      key: "view",
      header: <span className="sr-only">Open</span>,
      align: "right",
      cell: (o) => (
        <Button asChild size="sm" variant="ghost">
          <Link href={`/admin/orders/${o.id}`} aria-label={`Open order ${o.orderNumber}`}>
            Open <ArrowRight />
          </Link>
        </Button>
      ),
    },
  ];
  const filtered = Boolean(filters.q || filters.status || filters.paymentStatus || filters.paymentMethod);
  return (
    <>
      <DataTable columns={columns} rows={rows} rowKey={(o) => o.id} empty={filtered ? "No orders match these filters." : "No orders yet."} />
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/orders" searchParams={searchParams} />
    </>
  );
}
