import { describe, expect, it } from "vitest";
import { evaluateCoupon, normalizeCouponCode, type CouponLike } from "@/lib/pricing/coupons";
import { calculateTotals } from "@/lib/pricing/totals";
import { rupees } from "../support/fixtures";

const now = new Date("2026-06-01T10:00:00Z");
const coupon = (o: Partial<CouponLike> = {}): CouponLike => ({
  code: "WELCOME10",
  discountType: "PERCENT",
  discountValue: 10,
  minOrderValue: rupees(1000),
  maxDiscount: rupees(500),
  startsAt: null,
  expiresAt: null,
  usageLimit: null,
  perUserLimit: 1,
  usedCount: 0,
  isActive: true,
  ...o,
});

describe("coupons", () => {
  it("normalises codes", () => {
    expect(normalizeCouponCode("  welcome 10 ")).toBe("WELCOME10");
  });

  it("calculates percentage discounts with a cap", () => {
    expect(evaluateCoupon(coupon(), { subtotal: rupees(2000), now, userRedemptions: 0 })).toEqual({ ok: true, discount: rupees(200) });
    expect(evaluateCoupon(coupon(), { subtotal: rupees(9000), now, userRedemptions: 0 })).toEqual({ ok: true, discount: rupees(500) });
  });

  it("calculates fixed discounts but never more than the subtotal", () => {
    const flat = coupon({ discountType: "FIXED", discountValue: rupees(500), minOrderValue: 0, maxDiscount: null });
    expect(evaluateCoupon(flat, { subtotal: rupees(300), now, userRedemptions: 0 })).toEqual({ ok: true, discount: rupees(300) });
  });

  it.each([
    ["unknown", null, {}],
    ["inactive", coupon({ isActive: false }), {}],
    ["not started", coupon({ startsAt: new Date("2026-07-01") }), {}],
    ["expired", coupon({ expiresAt: new Date("2026-05-01") }), {}],
    ["usage limit reached", coupon({ usageLimit: 5, usedCount: 5 }), {}],
    ["already used by customer", coupon(), { userRedemptions: 1 }],
    ["below minimum", coupon(), { subtotal: rupees(999) }],
    ["empty cart", coupon({ minOrderValue: 0 }), { subtotal: 0 }],
  ])("rejects a coupon that is %s", (_label, c, ctx) => {
    const r = evaluateCoupon(c, { subtotal: rupees(2000), now, userRedemptions: 0, ...ctx });
    expect(r.ok).toBe(false);
  });
});

describe("order totals", () => {
  const settings = { shippingFee: rupees(99), freeShippingThreshold: rupees(1999), taxRate: 5, pricesIncludeTax: true };

  it("adds shipping below the free-shipping threshold and extracts included GST", () => {
    const t = calculateTotals([{ unitPrice: rupees(1499), quantity: 1 }], 0, settings);
    expect(t.subtotal).toBe(rupees(1499));
    expect(t.shippingFee).toBe(rupees(99));
    expect(t.total).toBe(rupees(1598));
    expect(t.tax).toBe(Math.round((rupees(1598) * 5) / 105));
    expect(t.freeShippingRemaining).toBe(rupees(500));
  });

  it("gives free shipping at the threshold (after discount)", () => {
    const t = calculateTotals([{ unitPrice: rupees(1000), quantity: 2 }], 0, settings);
    expect(t.shippingFee).toBe(0);
    expect(t.total).toBe(rupees(2000));
    const discounted = calculateTotals([{ unitPrice: rupees(1000), quantity: 2 }], rupees(200), settings);
    expect(discounted.shippingFee).toBe(rupees(99));
  });

  it("adds GST on top when prices exclude tax", () => {
    const t = calculateTotals([{ unitPrice: rupees(1000), quantity: 1 }], 0, { ...settings, pricesIncludeTax: false, freeShippingThreshold: null, shippingFee: 0 });
    expect(t.tax).toBe(rupees(50));
    expect(t.total).toBe(rupees(1050));
  });

  it("caps the discount at the subtotal and charges nothing for an empty cart", () => {
    expect(calculateTotals([{ unitPrice: rupees(100), quantity: 1 }], rupees(500), settings).total).toBe(rupees(99));
    expect(calculateTotals([], 0, settings)).toMatchObject({ subtotal: 0, shippingFee: 0, total: 0 });
  });
});
