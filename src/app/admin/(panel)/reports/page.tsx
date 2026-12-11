import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { DataTable, PageHeader, StatCard } from "@/components/admin/ui";
import { ColumnChart, Delta, RankedBars, SplitBar, TrendArea } from "@/components/admin/charts";
import { Card, CardHeader, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { requireStaff } from "@/lib/auth/session";
import { getReport, pctChange, RANGE_LABELS } from "@/lib/services/admin/reports";
import { parseRange, REPORT_RANGES, type ReportRange } from "@/lib/validation/admin/ops";
import { ORDER_STATUS_LABELS } from "@/lib/orders/status";
import { formatINR } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports & Analytics" };

const count = new Intl.NumberFormat("en-IN");

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireStaff("reports:view");
  const sp = await searchParams;
  const range = parseRange(Array.isArray(sp.range) ? sp.range[0] : sp.range);

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        description="Sales performance from confirmed orders. Revenue counts paid orders that were not cancelled or refunded."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/admin/reports/export?type=orders&range=${range}`} download>
                <Download /> Orders CSV
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`/api/admin/reports/export?type=products&range=${range}`} download>
                <Download /> Product sales CSV
              </a>
            </Button>
          </>
        }
      />

      <nav aria-label="Report period" className="mb-6 inline-flex flex-wrap gap-1 rounded-[var(--radius-md)] border border-line bg-white p-1">
        {REPORT_RANGES.map((r) => (
          <Link
            key={r}
            href={r === "30d" ? "/admin/reports" : `/admin/reports?range=${r}`}
            aria-current={r === range ? "page" : undefined}
            className={cn("rounded-[calc(var(--radius-md)-2px)] px-3.5 py-1.5 text-[13px] font-semibold transition", r === range ? "bg-ink text-white" : "text-muted hover:bg-cream hover:text-ink")}
          >
            {RANGE_LABELS[r]}
          </Link>
        ))}
      </nav>

      <Suspense key={range} fallback={<ReportSkeleton />}>
        <ReportBody range={range} />
      </Suspense>
    </>
  );
}

function Section({ title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader title={title} description={description} />
      <div className="p-5">{children}</div>
    </Card>
  );
}

async function ReportBody({ range }: { range: ReportRange }) {
  const r = await getReport(range);
  const label = RANGE_LABELS[range].toLowerCase();
  const statusRows = r.byStatus.map((s) => ({ name: ORDER_STATUS_LABELS[s.status], value: s.count }));

  return (
    <div className="space-y-6">
      <p className="text-[13px] text-muted">
        Showing orders placed from <span className="font-medium text-ink">{formatDate(r.since)}</span> to today (IST).
      </p>

      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue" value={formatINR(r.revenue)} hint={<Delta value={pctChange(r.revenue, r.previous.revenue)} />} tone="gold" />
        <StatCard label="Paid orders" value={count.format(r.paidOrders)} hint={<Delta value={pctChange(r.paidOrders, r.previous.paidOrders)} />} />
        <StatCard label="Average order value" value={formatINR(r.aov)} hint={<Delta value={pctChange(r.aov, r.previous.aov)} />} />
        <StatCard label="Orders placed" value={count.format(r.ordersPlaced)} hint={`All statuses · ${formatINR(r.discounts)} in discounts on paid orders`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`Revenue · ${label}`} description={`${formatINR(r.revenue)} from ${count.format(r.paidOrders)} paid orders`} className="lg:col-span-2">
          <TrendArea data={r.series.map((p) => ({ label: p.label, value: p.revenue }))} measure="revenue" title={`Revenue, ${label}`} noun="Revenue" height={280} />
        </Section>
        <Section title={`Orders placed · ${label}`} description="Every order created in the period, whatever its status">
          <ColumnChart data={r.series.map((p) => ({ label: p.label, value: p.orders }))} measure="orders" title={`Orders placed, ${label}`} noun="Orders" />
        </Section>
        <Section title="Orders by status" description="Current status of orders placed in the period">
          <RankedBars rows={statusRows} measure="orders" empty="No orders placed in this period." />
        </Section>
        <Section title="Payment method" description="Share of revenue from paid orders">
          <SplitBar
            segments={[
              { label: "Online (Razorpay)", value: r.paymentSplit.online.revenue, count: r.paymentSplit.online.orders },
              { label: "Cash on Delivery", value: r.paymentSplit.cod.revenue, count: r.paymentSplit.cod.orders },
            ]}
          />
        </Section>
        <Section title="Revenue by brand" description="Item sales in paid orders, before order-level discounts">
          <RankedBars rows={r.brands.map((b) => ({ name: b.name, value: b.revenue, detail: `${b.quantity} sold` }))} />
        </Section>
        <Section title="Top products" description="Item sales in paid orders, before order-level discounts" className="lg:col-span-2">
          <RankedBars rows={r.topProducts.map((p) => ({ name: p.name, value: p.revenue, detail: `${p.quantity} sold` }))} />
        </Section>
      </div>

      <section aria-labelledby="coupon-usage">
        <h2 id="coupon-usage" className="mb-3 text-[17px] font-semibold text-ink">
          Coupon usage
        </h2>
        <DataTable
          rows={r.coupons}
          rowKey={(c) => c.code}
          empty="No coupons were used on orders in this period."
          columns={[
            { key: "code", header: "Code", cell: (c) => <span className="font-mono text-[13px] font-semibold text-ink">{c.code}</span> },
            { key: "uses", header: "Orders", align: "right", cell: (c) => <span className="tabular-nums">{count.format(c.uses)}</span> },
            { key: "discount", header: "Discount given", align: "right", cell: (c) => <span className="tabular-nums">{formatINR(c.discount)}</span> },
            { key: "value", header: "Order value", align: "right", cell: (c) => <span className="font-semibold tabular-nums text-ink">{formatINR(c.orderValue)}</span> },
          ]}
        />
        <p className="mt-2 text-[12px] text-muted">Excludes cancelled and refunded orders. Order value includes unpaid Cash on Delivery orders.</p>
      </section>
    </div>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading report">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-[118px] rounded-[var(--radius-lg)]" />
        ))}
      </div>
      <Skeleton className="h-[400px] rounded-[var(--radius-lg)]" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[340px] rounded-[var(--radius-lg)]" />
        <Skeleton className="h-[340px] rounded-[var(--radius-lg)]" />
      </div>
    </div>
  );
}
