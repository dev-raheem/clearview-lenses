import "server-only";
import { db } from "@/lib/db";
import { OPEN_STATUSES } from "@/lib/orders/status";
import type { Prisma } from "@/generated/prisma/client";
import type { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import type { ReportRange } from "@/lib/validation/admin/ops";

/**
 * Analytics for the admin dashboard and reports. Every number here is computed from real
 * database rows – there is no sample or placeholder data. Revenue means orders whose payment
 * is confirmed (PAID) and that were not later cancelled or refunded. Time buckets use IST.
 */

export const REVENUE_EXCLUDED_STATUSES: OrderStatus[] = ["CANCELLED", "REFUNDED"];

export function revenueWhere(since?: Date): Prisma.OrderWhereInput {
  return { paymentStatus: "PAID", status: { notIn: REVENUE_EXCLUDED_STATUSES }, ...(since ? { createdAt: { gte: since } } : {}) };
}

/* ---------------------------------------------------------------- IST calendar helpers */

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 86_400_000;

type Unit = "day" | "week" | "month";

/** Calendar fields of an instant as seen on a clock in India. */
function istFields(d: Date) {
  const x = new Date(d.getTime() + IST_OFFSET_MS);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), dow: x.getUTCDay() };
}

/** UTC instant of 00:00 IST on the given IST calendar date (month/day may overflow; Date.UTC normalises). */
function istMidnight(y: number, m: number, d: number): Date {
  return new Date(Date.UTC(y, m, d) - IST_OFFSET_MS);
}

/** Start (UTC instant) of the IST bucket containing `d`. Weeks start on Monday, like Postgres. */
function bucketStart(unit: Unit, d: Date): Date {
  const f = istFields(d);
  if (unit === "month") return istMidnight(f.y, f.m, 1);
  if (unit === "week") return istMidnight(f.y, f.m, f.d - ((f.dow + 6) % 7));
  return istMidnight(f.y, f.m, f.d);
}

function addUnits(unit: Unit, start: Date, n: number): Date {
  const f = istFields(start);
  if (unit === "month") return istMidnight(f.y, f.m + n, 1);
  return istMidnight(f.y, f.m, f.d + n * (unit === "week" ? 7 : 1));
}

function bucketKey(d: Date): string {
  const f = istFields(d);
  return `${f.y}-${String(f.m + 1).padStart(2, "0")}-${String(f.d).padStart(2, "0")}`;
}

const dayLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" });

function bucketLabel(unit: Unit, d: Date): string {
  return unit === "month" ? monthLabel.format(d) : dayLabel.format(d);
}

/** Prisma stores DateTime as UTC `timestamp(3)` without zone: compare against a naive UTC string. */
function naiveUtc(d: Date): string {
  return d.toISOString().replace("T", " ").replace("Z", "");
}

export type SeriesPoint = { key: string; label: string; revenue: number; orders: number; paidOrders: number };

/**
 * Time series of revenue (paise) and order counts, one point per IST day/week/month, with empty
 * buckets filled with zeros so gaps read as "no sales" rather than being skipped.
 */
export async function getSeries(unit: Unit, count: number, now = new Date()): Promise<SeriesPoint[]> {
  const first = addUnits(unit, bucketStart(unit, now), -(count - 1));
  const rows = await db.$queryRaw<{ bucket: string; revenue: bigint; orders: number; paid_orders: number }[]>`
    SELECT to_char(date_trunc(${unit}::text, ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD') AS bucket,
           COALESCE(SUM(total) FILTER (WHERE "paymentStatus" = 'PAID' AND status NOT IN ('CANCELLED', 'REFUNDED')), 0)::bigint AS revenue,
           COUNT(*)::int AS orders,
           (COUNT(*) FILTER (WHERE "paymentStatus" = 'PAID' AND status NOT IN ('CANCELLED', 'REFUNDED')))::int AS paid_orders
    FROM "orders"
    WHERE "createdAt" >= ${naiveUtc(first)}::timestamp
    GROUP BY 1
    ORDER BY 1`;
  const byKey = new Map(rows.map((r) => [r.bucket, r]));
  return Array.from({ length: count }, (_, i) => {
    const start = addUnits(unit, first, i);
    const key = bucketKey(start);
    const row = byKey.get(key);
    return { key, label: bucketLabel(unit, start), revenue: Number(row?.revenue ?? 0), orders: row?.orders ?? 0, paidOrders: row?.paid_orders ?? 0 };
  });
}

/* ---------------------------------------------------------------- dashboard */

export async function getDashboardKpis() {
  const pendingStatuses = OPEN_STATUSES.filter((s) => s !== "SHIPPED" && s !== "OUT_FOR_DELIVERY");
  const [revenue, totalOrders, pendingOrders, deliveredOrders, totalCustomers, activeProducts, pendingPrescriptions] = await Promise.all([
    db.order.aggregate({ where: revenueWhere(), _sum: { total: true }, _count: true }),
    db.order.count(),
    db.order.count({ where: { status: { in: pendingStatuses } } }),
    db.order.count({ where: { status: "DELIVERED" } }),
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.product.count({ where: { isActive: true, archivedAt: null } }),
    db.prescription.count({ where: { status: { in: ["PENDING", "UNDER_REVIEW"] } } }),
  ]);
  return {
    revenue: revenue._sum.total ?? 0,
    paidOrders: revenue._count,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    totalCustomers,
    activeProducts,
    pendingPrescriptions,
  };
}

export type RankedRow = { name: string; revenue: number; quantity: number };

/** Item sales by product (line totals, before order-level discounts) for paid, non-cancelled orders. */
export async function getTopProducts(since: Date, take = 5): Promise<RankedRow[]> {
  const rows = await db.orderItem.groupBy({
    by: ["productName"],
    where: { order: revenueWhere(since) },
    _sum: { lineTotal: true, quantity: true },
    orderBy: { _sum: { lineTotal: "desc" } },
    take,
  });
  return rows.map((r) => ({ name: r.productName, revenue: r._sum.lineTotal ?? 0, quantity: r._sum.quantity ?? 0 }));
}

export async function getBrandPerformance(since: Date, take = 8): Promise<RankedRow[]> {
  const rows = await db.orderItem.groupBy({
    by: ["brandName"],
    where: { order: revenueWhere(since) },
    _sum: { lineTotal: true, quantity: true },
    orderBy: { _sum: { lineTotal: "desc" } },
    take,
  });
  return rows.map((r) => ({ name: r.brandName, revenue: r._sum.lineTotal ?? 0, quantity: r._sum.quantity ?? 0 }));
}

export async function getDashboardCharts(now = new Date()) {
  const since90 = bucketStart("day", new Date(now.getTime() - 89 * DAY_MS));
  const [daily, monthly, weekly, topProducts, brands] = await Promise.all([
    getSeries("day", 30, now),
    getSeries("month", 12, now),
    getSeries("week", 12, now),
    getTopProducts(since90, 5),
    getBrandPerformance(since90, 6),
  ]);
  return { daily, monthly, weekly, topProducts, brands };
}

export async function getRecentOrders(take = 8) {
  return db.order.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      orderNumber: true,
      shipName: true,
      total: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      createdAt: true,
      items: { select: { productName: true }, orderBy: { createdAt: "asc" }, take: 1 },
      _count: { select: { items: true } },
    },
  });
}

/* ---------------------------------------------------------------- reports */

export const RANGE_LABELS: Record<ReportRange, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  "12m": "Last 12 months",
};

const RANGE_SPEC: Record<ReportRange, { unit: Unit; count: number }> = {
  "7d": { unit: "day", count: 7 },
  "30d": { unit: "day", count: 30 },
  "90d": { unit: "day", count: 90 },
  "12m": { unit: "month", count: 12 },
};

/** Start of the range (00:00 IST on its first day) and of the equally long period before it. */
export function rangeToSince(range: ReportRange, now = new Date()): { since: Date; previousSince: Date } {
  const today = bucketStart("day", now);
  const since =
    range === "12m" ? addUnits("month", bucketStart("month", now), -11) : addUnits("day", today, -(Number.parseInt(range, 10) - 1));
  const span = now.getTime() - since.getTime();
  return { since, previousSince: new Date(since.getTime() - span) };
}

export async function getReport(range: ReportRange, now = new Date()) {
  const { since, previousSince } = rangeToSince(range, now);
  const spec = RANGE_SPEC[range];
  const placed = { createdAt: { gte: since } } satisfies Prisma.OrderWhereInput;

  const [current, previous, ordersPlaced, previousOrdersPlaced, series, byStatus, byMethod, topProducts, brands, coupons] = await Promise.all([
    db.order.aggregate({ where: revenueWhere(since), _sum: { total: true, discount: true }, _count: true }),
    db.order.aggregate({ where: { ...revenueWhere(previousSince), createdAt: { gte: previousSince, lt: since } }, _sum: { total: true }, _count: true }),
    db.order.count({ where: placed }),
    db.order.count({ where: { createdAt: { gte: previousSince, lt: since } } }),
    getSeries(spec.unit, spec.count, now),
    db.order.groupBy({ by: ["status"], where: placed, _count: { _all: true }, orderBy: { status: "asc" } }),
    db.order.groupBy({ by: ["paymentMethod"], where: revenueWhere(since), _count: { _all: true }, _sum: { total: true }, orderBy: { paymentMethod: "asc" } }),
    getTopProducts(since, 10),
    getBrandPerformance(since, 8),
    db.order.groupBy({
      by: ["couponCode"],
      where: { ...placed, couponCode: { not: null }, status: { notIn: REVENUE_EXCLUDED_STATUSES } },
      _count: { _all: true },
      _sum: { discount: true, total: true },
      orderBy: { _count: { couponCode: "desc" } },
      take: 10,
    }),
  ]);

  const revenue = current._sum.total ?? 0;
  const paidOrders = current._count;
  const prevRevenue = previous._sum.total ?? 0;
  const prevPaid = previous._count;
  const methodTotals = new Map<PaymentMethod, { orders: number; revenue: number }>(byMethod.map((m) => [m.paymentMethod, { orders: m._count._all, revenue: m._sum.total ?? 0 }]));

  return {
    range,
    since,
    revenue,
    paidOrders,
    ordersPlaced,
    aov: paidOrders ? Math.round(revenue / paidOrders) : 0,
    discounts: current._sum.discount ?? 0,
    previous: { revenue: prevRevenue, paidOrders: prevPaid, ordersPlaced: previousOrdersPlaced, aov: prevPaid ? Math.round(prevRevenue / prevPaid) : 0 },
    series,
    seriesUnit: spec.unit,
    byStatus: byStatus.map((s) => ({ status: s.status, count: s._count._all })).sort((a, b) => b.count - a.count),
    paymentSplit: {
      online: methodTotals.get("RAZORPAY") ?? { orders: 0, revenue: 0 },
      cod: methodTotals.get("COD") ?? { orders: 0, revenue: 0 },
    },
    topProducts,
    brands,
    coupons: coupons.map((c) => ({ code: c.couponCode ?? "—", uses: c._count._all, discount: c._sum.discount ?? 0, orderValue: c._sum.total ?? 0 })),
  };
}

/** Percentage change, or null when there is no base to compare with. */
export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/* ---------------------------------------------------------------- CSV export data */

export async function getOrdersForExport(since: Date) {
  return db.order.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 10_000,
    select: {
      orderNumber: true,
      createdAt: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      subtotal: true,
      discount: true,
      shippingFee: true,
      total: true,
      couponCode: true,
      shipName: true,
      shipPhone: true,
      shipEmail: true,
      shipCity: true,
      shipPincode: true,
      _count: { select: { items: true } },
    },
  });
}

export async function getProductSalesForExport(since: Date) {
  const rows = await db.orderItem.groupBy({
    by: ["productSku", "productName", "brandName"],
    where: { order: revenueWhere(since) },
    _sum: { lineTotal: true, quantity: true },
    _count: { _all: true },
    orderBy: { _sum: { lineTotal: "desc" } },
  });
  return rows.map((r) => ({ sku: r.productSku, name: r.productName, brand: r.brandName, lines: r._count._all, quantity: r._sum.quantity ?? 0, revenue: r._sum.lineTotal ?? 0 }));
}
