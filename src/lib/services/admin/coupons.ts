import "server-only";
import { db } from "@/lib/db";

export type CouponState = { label: "Live" | "Inactive" | "Scheduled" | "Expired" | "Used up"; tone: "success" | "neutral" | "info" | "warning" | "danger" };

export function couponState(c: { isActive: boolean; startsAt: Date | null; expiresAt: Date | null; usageLimit: number | null; usedCount: number }, now = new Date()): CouponState {
  if (!c.isActive) return { label: "Inactive", tone: "neutral" };
  if (c.expiresAt && c.expiresAt <= now) return { label: "Expired", tone: "danger" };
  if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return { label: "Used up", tone: "warning" };
  if (c.startsAt && c.startsAt > now) return { label: "Scheduled", tone: "info" };
  return { label: "Live", tone: "success" };
}

export const COUPON_PAGE_SIZE = 25;

export async function listCoupons({ q, status, page }: { q?: string; status?: string; page: number }) {
  const now = new Date();
  const where = {
    AND: [
      q ? { OR: [{ code: { contains: q, mode: "insensitive" as const } }, { description: { contains: q, mode: "insensitive" as const } }] } : {},
      status === "active" ? { isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] } : {},
      status === "inactive" ? { isActive: false } : {},
      status === "expired" ? { expiresAt: { lte: now } } : {},
    ],
  };
  const total = await db.coupon.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / COUPON_PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const items = await db.coupon.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    skip: (current - 1) * COUPON_PAGE_SIZE,
    take: COUPON_PAGE_SIZE,
    include: { _count: { select: { redemptions: true } } },
  });
  return { items, total, page: current, pageCount, now };
}

export async function getCouponDetail(id: string) {
  const coupon = await db.coupon.findUnique({ where: { id }, include: { _count: { select: { redemptions: true } } } });
  if (!coupon) return null;
  const [redemptions, totals] = await Promise.all([
    db.couponRedemption.findMany({
      where: { couponId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { order: { select: { id: true, orderNumber: true, status: true, total: true, shipName: true } } },
    }),
    db.couponRedemption.aggregate({ where: { couponId: id }, _sum: { discountAmount: true } }),
  ]);
  return { coupon, redemptions, totalDiscount: totals._sum.discountAmount ?? 0 };
}
