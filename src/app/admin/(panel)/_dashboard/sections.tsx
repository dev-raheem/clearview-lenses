import Link from "next/link";
import { AlertTriangle, ArrowRight, BarChart3, CheckCircle2, Clock, FileHeart, IndianRupee, Package, PackageCheck, ShoppingBag, Users } from "lucide-react";
import { Card, CardHeader, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { DataTable, OrderStatusBadge, PaymentStatusBadge, StatCard, type Column } from "@/components/admin/ui";
import { ColumnChart, RankedBars, TrendArea } from "@/components/admin/charts";
import { getDashboardCharts, getDashboardKpis, getRecentOrders } from "@/lib/services/admin/reports";
import { getSettings } from "@/lib/services/settings";
import { env, isRazorpayConfigured } from "@/lib/env";
import { formatINR } from "@/lib/money";
import { cn, formatDate } from "@/lib/utils";

export type DashboardAccess = { revenue: boolean; orders: boolean; customers: boolean; products: boolean; prescriptionCount: boolean; prescriptionLink: boolean; settings: boolean };

const count = new Intl.NumberFormat("en-IN");

/* ---------------------------------------------------------------- setup checklist */

export async function SetupChecklist() {
  const settings = await getSettings();
  const e = env();
  const items: { title: string; detail: string; href?: string; cta?: string }[] = [];
  const digits = (v: string) => v.replace(/\D/g, "");
  if (!settings.phone || digits(settings.phone).includes("00000") || !settings.whatsappNumber || /0{8,}/.test(digits(settings.whatsappNumber))) {
    items.push({
      title: "Replace the demo contact details",
      detail: "The store phone or WhatsApp number is still a placeholder. Customers see these on every page.",
      href: "/admin/settings",
      cta: "Open settings",
    });
  }
  if (!isRazorpayConfigured()) {
    items.push({ title: "Razorpay is not configured", detail: "Online payments are switched off until RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set. Only Cash on Delivery works." });
  } else if (!e.RAZORPAY_WEBHOOK_SECRET) {
    items.push({ title: "Razorpay webhook secret is missing", detail: "Set RAZORPAY_WEBHOOK_SECRET so payments that finish after the customer closes the page are still confirmed." });
  }
  if (e.EMAIL_PROVIDER === "console") {
    items.push({ title: "Emails are not being delivered", detail: "EMAIL_PROVIDER is set to console, so order and prescription emails are only written to the server log. Configure Resend to send them." });
  }

  if (items.length === 0) {
    return (
      <div className="mb-6 flex items-center gap-3 rounded-[var(--radius-lg)] border border-success/20 bg-success-soft px-5 py-3.5 text-sm text-success">
        <CheckCircle2 className="size-4 shrink-0" /> Store setup is complete: contact details, payments and email are configured.
      </div>
    );
  }
  return (
    <Card className="mb-6 border-warning/30">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="size-4 text-warning" /> Finish setting up your store
          </span>
        }
        description={`${items.length} item${items.length === 1 ? "" : "s"} need attention before going live.`}
      />
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.title} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-ink">{item.title}</p>
              <p className="mt-0.5 text-[13px] text-muted">{item.detail}</p>
            </div>
            {item.href && (
              <Button asChild size="sm" variant="outline">
                <Link href={item.href}>
                  {item.cta} <ArrowRight />
                </Link>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------------------------------------------------------------- KPIs */

function LinkedStat({ href, children }: { href?: string; children: React.ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <Link href={href} className="block rounded-[var(--radius-lg)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgb(16_16_16/0.06)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
      {children}
    </Link>
  );
}

export async function KpiGrid({ access }: { access: DashboardAccess }) {
  const k = await getDashboardKpis();
  return (
    <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {access.revenue && (
        <StatCard label="Total revenue" value={formatINR(k.revenue)} hint={`From ${count.format(k.paidOrders)} paid orders, excluding cancelled and refunded`} icon={<IndianRupee />} tone="gold" />
      )}
      <LinkedStat href={access.orders ? "/admin/orders" : undefined}>
        <StatCard label="Total orders" value={count.format(k.totalOrders)} hint="All orders ever placed" icon={<ShoppingBag />} />
      </LinkedStat>
      <LinkedStat href={access.orders ? "/admin/orders" : undefined}>
        <StatCard label="Pending orders" value={count.format(k.pendingOrders)} hint="Open and not yet shipped" icon={<Clock />} tone={k.pendingOrders > 0 ? "warning" : "default"} />
      </LinkedStat>
      <LinkedStat href={access.orders ? "/admin/orders?status=DELIVERED" : undefined}>
        <StatCard label="Delivered orders" value={count.format(k.deliveredOrders)} icon={<PackageCheck />} />
      </LinkedStat>
      <LinkedStat href={access.customers ? "/admin/customers" : undefined}>
        <StatCard label="Customers" value={count.format(k.totalCustomers)} hint="Registered customer accounts" icon={<Users />} />
      </LinkedStat>
      <LinkedStat href={access.products ? "/admin/products" : undefined}>
        <StatCard label="Active products" value={count.format(k.activeProducts)} hint="Live in the catalogue" icon={<Package />} />
      </LinkedStat>
      {access.prescriptionCount && (
        <LinkedStat href={access.prescriptionLink ? "/admin/prescriptions" : undefined}>
          <StatCard label="Prescriptions to review" value={count.format(k.pendingPrescriptions)} hint="Pending or under review" icon={<FileHeart />} tone={k.pendingPrescriptions > 0 ? "warning" : "default"} />
        </LinkedStat>
      )}
      <StatCard
        label="Conversion rate"
        value={<span className="text-lg font-semibold text-muted">Not configured</span>}
        hint="Connect a website analytics tool to measure visits and conversion. No estimate is shown."
        icon={<BarChart3 />}
      />
    </section>
  );
}

export function KpiSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading key figures">
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="h-[118px] rounded-[var(--radius-lg)]" />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- charts */

function ChartCard({ title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader title={title} description={description} />
      <div className="p-5">{children}</div>
    </Card>
  );
}

export async function DashboardCharts() {
  const c = await getDashboardCharts();
  const revenue30 = c.daily.reduce((a, d) => a + d.revenue, 0);
  const paid30 = c.daily.reduce((a, d) => a + d.paidOrders, 0);
  const revenue12m = c.monthly.reduce((a, d) => a + d.revenue, 0);
  const orders12w = c.weekly.reduce((a, d) => a + d.orders, 0);
  return (
    <section aria-label="Sales charts" className="grid gap-4 lg:grid-cols-2">
      <ChartCard title="Revenue · last 30 days" description={`${formatINR(revenue30)} from ${count.format(paid30)} paid orders`} className="lg:col-span-2">
        <TrendArea data={c.daily.map((d) => ({ label: d.label, value: d.revenue }))} measure="revenue" title="Daily revenue, last 30 days" noun="Revenue" height={260} />
      </ChartCard>
      <ChartCard title="Monthly sales · 12 months" description={`${formatINR(revenue12m)} in paid orders`}>
        <ColumnChart data={c.monthly.map((d) => ({ label: d.label, value: d.revenue }))} measure="revenue" title="Monthly revenue, last 12 months" noun="Revenue" />
      </ChartCard>
      <ChartCard title="Orders per week · 12 weeks" description={`${count.format(orders12w)} orders placed (all statuses), weeks start Monday`}>
        <ColumnChart data={c.weekly.map((d) => ({ label: `w/c ${d.label}`, value: d.orders }))} measure="orders" title="Orders placed per week, last 12 weeks" noun="Orders" />
      </ChartCard>
      <ChartCard title="Top products · 90 days" description="Item sales in paid orders, before order-level discounts">
        <RankedBars rows={c.topProducts.map((p) => ({ name: p.name, value: p.revenue, detail: `${p.quantity} sold` }))} />
      </ChartCard>
      <ChartCard title="Revenue by brand · 90 days" description="Item sales in paid orders, before order-level discounts">
        <RankedBars rows={c.brands.map((b) => ({ name: b.name, value: b.revenue, detail: `${b.quantity} sold` }))} />
      </ChartCard>
    </section>
  );
}

export function ChartsSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy="true" aria-label="Loading charts">
      <Skeleton className="h-[380px] rounded-[var(--radius-lg)] lg:col-span-2" />
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-[340px] rounded-[var(--radius-lg)]" />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- recent orders */

type RecentOrder = Awaited<ReturnType<typeof getRecentOrders>>[number];

const recentColumns: Column<RecentOrder>[] = [
  {
    key: "order",
    header: "Order ID",
    cell: (o) => (
      <Link href={`/admin/orders/${o.id}`} className="font-semibold text-ink hover:underline">
        {o.orderNumber}
      </Link>
    ),
  },
  { key: "customer", header: "Customer", cell: (o) => <span className="font-medium text-ink">{o.shipName}</span> },
  {
    key: "product",
    header: "Product",
    cell: (o) => (
      <span className="block max-w-[220px] truncate" title={o.items[0]?.productName}>
        {o.items[0]?.productName ?? "—"}
        {o._count.items > 1 && <span className="text-muted"> +{o._count.items - 1} more</span>}
      </span>
    ),
  },
  { key: "amount", header: "Amount", align: "right", cell: (o) => <span className="font-semibold tabular-nums text-ink">{formatINR(o.total)}</span> },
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
  { key: "status", header: "Order status", cell: (o) => <OrderStatusBadge status={o.status} /> },
  { key: "date", header: "Date", cell: (o) => <span className="whitespace-nowrap">{formatDate(o.createdAt)}</span> },
  {
    key: "view",
    header: <span className="sr-only">View</span>,
    align: "right",
    cell: (o) => (
      <Button asChild size="sm" variant="ghost">
        <Link href={`/admin/orders/${o.id}`} aria-label={`View order ${o.orderNumber}`}>
          View <ArrowRight />
        </Link>
      </Button>
    ),
  },
];

export async function RecentOrders() {
  const orders = await getRecentOrders(8);
  return (
    <section aria-labelledby="recent-orders">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id="recent-orders" className="text-[17px] font-semibold text-ink">
          Recent orders
        </h2>
        <Link href="/admin/orders" className="inline-flex items-center gap-1 text-[13px] font-semibold text-gold-deep hover:text-ink">
          All orders <ArrowRight className="size-4" />
        </Link>
      </div>
      <DataTable columns={recentColumns} rows={orders} rowKey={(o) => o.id} empty="No orders yet. They will appear here as soon as customers check out." />
    </section>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading table">
      <Skeleton className="h-6 w-40" />
      <div className="rounded-[var(--radius-lg)] border border-line bg-white p-4">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="mb-3 h-8 last:mb-0" />
        ))}
      </div>
    </div>
  );
}
