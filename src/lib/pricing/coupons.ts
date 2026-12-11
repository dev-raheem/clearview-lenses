import type { DiscountType } from "@/generated/prisma/enums";
import { formatINR } from "@/lib/money";

export type CouponLike = {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  isActive: boolean;
};

export type CouponEvaluation = { ok: true; discount: number } | { ok: false; reason: string };

export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

/** Pure coupon validation – the server calls this with fresh DB data on every cart view and again inside the order transaction. */
export function evaluateCoupon(
  coupon: CouponLike | null | undefined,
  ctx: { subtotal: number; now: Date; userRedemptions: number },
): CouponEvaluation {
  if (!coupon) return { ok: false, reason: "This coupon code is not valid." };
  if (!coupon.isActive) return { ok: false, reason: "This coupon is no longer active." };
  if (coupon.startsAt && coupon.startsAt > ctx.now) return { ok: false, reason: "This coupon is not active yet." };
  if (coupon.expiresAt && coupon.expiresAt < ctx.now) return { ok: false, reason: "This coupon has expired." };
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return { ok: false, reason: "This coupon has reached its usage limit." };
  if (coupon.perUserLimit !== null && ctx.userRedemptions >= coupon.perUserLimit) return { ok: false, reason: "You have already used this coupon." };
  if (ctx.subtotal <= 0) return { ok: false, reason: "Add items to your cart to use a coupon." };
  if (ctx.subtotal < coupon.minOrderValue) return { ok: false, reason: `Add items worth ${formatINR(coupon.minOrderValue - ctx.subtotal)} more to use this coupon (minimum order ${formatINR(coupon.minOrderValue)}).` };

  let discount: number;
  if (coupon.discountType === "PERCENT") {
    const pct = Math.min(100, Math.max(0, coupon.discountValue));
    discount = Math.floor((ctx.subtotal * pct) / 100);
    if (coupon.maxDiscount !== null) discount = Math.min(discount, coupon.maxDiscount);
  } else {
    discount = Math.max(0, coupon.discountValue);
  }
  discount = Math.min(discount, ctx.subtotal);
  if (discount <= 0) return { ok: false, reason: "This coupon does not apply to your cart." };
  return { ok: true, discount };
}
