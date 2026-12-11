import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { UserFacingError } from "@/lib/actions/result";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentMethod, PaymentRecordStatus, PaymentStatus } from "@/generated/prisma/enums";

export const PAGE_SIZE = 20;

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export function firstParam(sp: SearchParamsRecord, key: string): string {
  const v = sp[key];
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

export function pageParam(sp: SearchParamsRecord): number {
  const n = Number.parseInt(firstParam(sp, "page"), 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10_000) : 1;
}

function oneOf<T extends string>(values: Record<string, T>, raw: string): T | undefined {
  return (Object.values(values) as string[]).includes(raw) ? (raw as T) : undefined;
}

/* ---------------------------------------------------------------- orders list */

export type OrderFilters = { q: string; status?: OrderStatus; paymentStatus?: PaymentStatus; paymentMethod?: PaymentMethod; page: number };

export function parseOrderFilters(sp: SearchParamsRecord): OrderFilters {
  return {
    q: firstParam(sp, "q").slice(0, 100),
    status: oneOf(OrderStatus, firstParam(sp, "status")),
    paymentStatus: oneOf(PaymentStatus, firstParam(sp, "paymentStatus")),
    paymentMethod: oneOf(PaymentMethod, firstParam(sp, "paymentMethod")),
    page: pageParam(sp),
  };
}

/** Search clauses. Phone/email matching is only offered to roles allowed to see contact details. */
function orderSearch(q: string, includeContact: boolean): Prisma.OrderWhereInput[] {
  const clauses: Prisma.OrderWhereInput[] = [
    { orderNumber: { contains: q, mode: "insensitive" } },
    { shipName: { contains: q, mode: "insensitive" } },
  ];
  if (!includeContact) return clauses;
  clauses.push({ shipEmail: { contains: q, mode: "insensitive" } }, { user: { is: { email: { contains: q, mode: "insensitive" } } } }, { shipPhone: { contains: q } });
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 4 && /^[\d\s+()-]+$/.test(q) && digits !== q) clauses.push({ shipPhone: { contains: digits.slice(-10) } });
  return clauses;
}

export async function listOrders(f: OrderFilters, opts: { includeContactSearch: boolean }) {
  const where: Prisma.OrderWhereInput = {
    ...(f.status ? { status: f.status } : {}),
    ...(f.paymentStatus ? { paymentStatus: f.paymentStatus } : {}),
    ...(f.paymentMethod ? { paymentMethod: f.paymentMethod } : {}),
    ...(f.q ? { OR: orderSearch(f.q, opts.includeContactSearch) } : {}),
  };
  const [total, rows] = await Promise.all([
    db.order.count({ where }),
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        shipName: true,
        shipPhone: true,
        shipEmail: true,
        shipCity: true,
        total: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        createdAt: true,
        items: { select: { productName: true, prescriptionMode: true, prescription: { select: { status: true } } }, orderBy: { createdAt: "asc" } },
      },
    }),
  ]);
  return { rows, total, page: f.page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/* ---------------------------------------------------------------- order detail */

export async function getOrderDetail(id: string) {
  const order = await db.order.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } },
      items: {
        orderBy: { createdAt: "asc" },
        include: { prescription: { select: { id: true, reference: true, status: true } } },
      },
      statusHistory: { orderBy: { createdAt: "desc" }, include: { changedBy: { select: { name: true } } } },
      notes: { orderBy: { createdAt: "desc" }, include: { author: { select: { name: true } } } },
      payments: { orderBy: { createdAt: "desc" } },
      shipment: true,
      couponRedemption: { select: { discountAmount: true, coupon: { select: { code: true } } } },
    },
  });
  if (!order) return null;
  const auditLogs = await db.auditLog.findMany({
    where: { entityType: "order", entityId: order.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { actor: { select: { name: true } } },
  });
  return { ...order, auditLogs };
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderDetail>>>;

export async function addOrderNote(input: { orderId: string; body: string; actorId: string; ip: string | null }) {
  const order = await db.order.findUnique({ where: { id: input.orderId }, select: { id: true, orderNumber: true } });
  if (!order) throw new UserFacingError("Order not found.");
  await db.$transaction(async (tx) => {
    const note = await tx.orderNote.create({ data: { orderId: order.id, authorId: input.actorId, body: input.body } });
    // Note text may contain customer details – only its id and length go to the audit log.
    await audit({ actorId: input.actorId, action: "order.note_added", entityType: "order", entityId: order.id, metadata: { orderNumber: order.orderNumber, noteId: note.id, length: input.body.length }, ipAddress: input.ip }, tx);
  });
  return order;
}

export async function updateTracking(input: { orderId: string; carrier: string | null; trackingNumber: string | null; trackingUrl: string | null; actorId: string; ip: string | null }) {
  const order = await db.order.findUnique({ where: { id: input.orderId }, select: { id: true, orderNumber: true, status: true } });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.status === "CANCELLED" || order.status === "REFUNDED") throw new UserFacingError("Tracking cannot be added to a cancelled or refunded order.");
  const data = { carrier: input.carrier, trackingNumber: input.trackingNumber, trackingUrl: input.trackingUrl };
  await db.$transaction(async (tx) => {
    await tx.shipment.upsert({ where: { orderId: order.id }, create: { orderId: order.id, ...data }, update: data });
    await audit({ actorId: input.actorId, action: "order.tracking_updated", entityType: "order", entityId: order.id, metadata: { orderNumber: order.orderNumber, ...data }, ipAddress: input.ip }, tx);
  });
  return order;
}

/* ---------------------------------------------------------------- payments */

export type PaymentFilters = { q: string; status?: PaymentRecordStatus; provider?: PaymentMethod; page: number };

export function parsePaymentFilters(sp: SearchParamsRecord): PaymentFilters {
  return {
    q: firstParam(sp, "q").slice(0, 100),
    status: oneOf(PaymentRecordStatus, firstParam(sp, "status")),
    provider: oneOf(PaymentMethod, firstParam(sp, "provider")),
    page: pageParam(sp),
  };
}

function paymentWhere(f: Omit<PaymentFilters, "page">): Prisma.PaymentWhereInput {
  return {
    ...(f.status ? { status: f.status } : {}),
    ...(f.provider ? { provider: f.provider } : {}),
    ...(f.q
      ? {
          OR: [
            { order: { is: { orderNumber: { contains: f.q, mode: "insensitive" } } } },
            { providerOrderId: { contains: f.q, mode: "insensitive" } },
            { providerPaymentId: { contains: f.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

export async function listPayments(f: PaymentFilters) {
  const where = paymentWhere(f);
  const [total, rows] = await Promise.all([
    db.payment.count({ where }),
    db.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { order: { select: { id: true, orderNumber: true, shipName: true } } },
    }),
  ]);
  return { rows, total, page: f.page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Totals by payment record status for the current filters (ignoring the status filter itself). */
export async function paymentSummary(f: Omit<PaymentFilters, "page" | "status">) {
  const rows = await db.payment.groupBy({
    by: ["status"],
    where: paymentWhere(f),
    _sum: { amount: true, refundedAmount: true },
    _count: { _all: true },
    orderBy: { status: "asc" },
  });
  const get = (s: PaymentRecordStatus) => rows.find((r) => r.status === s);
  const sum = (s: PaymentRecordStatus) => get(s)?._sum.amount ?? 0;
  const count = (s: PaymentRecordStatus) => get(s)?._count._all ?? 0;
  return {
    captured: { amount: sum("CAPTURED"), count: count("CAPTURED") },
    failed: { amount: sum("FAILED"), count: count("FAILED") },
    pending: { amount: sum("CREATED") + sum("AUTHORIZED"), count: count("CREATED") + count("AUTHORIZED") },
    refunded: { amount: rows.reduce((acc, r) => acc + (r._sum.refundedAmount ?? 0), 0), count: count("REFUNDED") },
  };
}
