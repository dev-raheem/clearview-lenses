import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, RotateCcw, XCircle } from "lucide-react";
import { DataTable, PageHeader, Pagination, StatCard } from "@/components/admin/ui";
import { FilterBar } from "@/components/admin/client";
import { PAYMENT_RECORD_LABELS, PaymentRecordBadge } from "@/components/admin/ops-badges";
import { Skeleton } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { listPayments, parsePaymentFilters, paymentSummary, type PaymentFilters } from "@/lib/services/admin/orders";
import { formatINR } from "@/lib/money";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const user = await requireStaff("payments:read");
  const sp = await searchParams;
  const filters = parsePaymentFilters(sp);
  const canOpenOrders = can(user.role, "orders:read");

  return (
    <>
      <PageHeader
        title="Payments"
        description="Every payment attempt recorded by checkout and the Razorpay webhook. Statuses here are set by the server after verification, never by the browser."
      />
      <Suspense key={`summary-${filters.q}-${filters.provider ?? ""}`} fallback={<SummarySkeleton />}>
        <Summary filters={filters} />
      </Suspense>
      <Suspense fallback={<Skeleton className="mb-4 h-11" />}>
        <FilterBar
          searchPlaceholder="Search order number, Razorpay order or payment ID"
          filters={[
            { name: "status", label: "Status", options: Object.entries(PAYMENT_RECORD_LABELS).map(([value, label]) => ({ value, label })) },
            {
              name: "provider",
              label: "Provider",
              options: [
                { value: "RAZORPAY", label: "Razorpay" },
                { value: "COD", label: "Cash on Delivery" },
              ],
            },
          ]}
        />
      </Suspense>
      <Suspense key={JSON.stringify(filters)} fallback={<Skeleton className="h-[480px] rounded-[var(--radius-lg)]" />}>
        <PaymentsTable filters={filters} searchParams={sp} canOpenOrders={canOpenOrders} />
      </Suspense>
    </>
  );
}

async function Summary({ filters }: { filters: PaymentFilters }) {
  const s = await paymentSummary({ q: filters.q, provider: filters.provider });
  const n = (c: number) => `${c} payment${c === 1 ? "" : "s"}`;
  return (
    <section aria-label="Payment totals" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Captured" value={formatINR(s.captured.amount)} hint={n(s.captured.count)} icon={<CheckCircle2 />} tone="gold" />
      <StatCard label="Failed" value={formatINR(s.failed.amount)} hint={n(s.failed.count)} icon={<XCircle />} tone={s.failed.count ? "warning" : "default"} />
      <StatCard label="Awaiting confirmation" value={formatINR(s.pending.amount)} hint={`${n(s.pending.count)} created or authorized`} icon={<Clock />} />
      <StatCard label="Refunded" value={formatINR(s.refunded.amount)} hint={n(s.refunded.count)} icon={<RotateCcw />} />
    </section>
  );
}

function SummarySkeleton() {
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-[118px] rounded-[var(--radius-lg)]" />
      ))}
    </div>
  );
}

async function PaymentsTable({ filters, searchParams, canOpenOrders }: { filters: PaymentFilters; searchParams: Record<string, string | string[] | undefined>; canOpenOrders: boolean }) {
  const { rows, total, page, pageCount } = await listPayments(filters);
  const filtered = Boolean(filters.q || filters.status || filters.provider);
  return (
    <>
      <DataTable
        rows={rows}
        rowKey={(p) => p.id}
        empty={filtered ? "No payments match these filters." : "No payments recorded yet."}
        columns={[
          {
            key: "order",
            header: "Order",
            cell: (p) => (
              <div>
                {canOpenOrders ? (
                  <Link href={`/admin/orders/${p.order.id}`} className="font-semibold text-ink hover:underline">
                    {p.order.orderNumber}
                  </Link>
                ) : (
                  <span className="font-semibold text-ink">{p.order.orderNumber}</span>
                )}
                <p className="text-[12px] text-muted">{p.order.shipName}</p>
              </div>
            ),
          },
          { key: "provider", header: "Provider", cell: (p) => (p.provider === "COD" ? "Cash on Delivery" : "Razorpay") },
          {
            key: "ids",
            header: "Provider IDs",
            cell: (p) => (
              <div className="font-mono text-[12px] leading-relaxed">
                <p>{p.providerOrderId ?? "—"}</p>
                {p.providerPaymentId && <p className="text-muted">{p.providerPaymentId}</p>}
              </div>
            ),
          },
          { key: "method", header: "Method", cell: (p) => p.method ?? "—" },
          {
            key: "status",
            header: "Status",
            cell: (p) => (
              <div>
                <PaymentRecordBadge status={p.status} />
                {(p.errorCode || p.errorDescription) && (
                  <p className="mt-1 max-w-[220px] truncate text-[12px] text-danger" title={p.errorDescription ?? undefined}>
                    {p.errorDescription ?? p.errorCode}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            cell: (p) => (
              <div className="tabular-nums">
                <p className="font-semibold text-ink">{formatINR(p.amount)}</p>
                {p.refundedAmount > 0 && <p className="text-[12px] text-muted">Refunded {formatINR(p.refundedAmount)}</p>}
              </div>
            ),
          },
          { key: "date", header: "Created", cell: (p) => <span className="whitespace-nowrap text-[12.5px]">{formatDateTime(p.createdAt)}</span> },
        ]}
      />
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/payments" searchParams={searchParams} />
    </>
  );
}
