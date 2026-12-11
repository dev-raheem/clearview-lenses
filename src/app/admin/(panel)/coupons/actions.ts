"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { bool, int, optStr, rupees, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { normalizeCouponCode } from "@/lib/pricing/coupons";
import { couponSchema, parseIstDateTime } from "@/lib/validation/admin/coupons";

export async function saveCoupon(couponId: string | null, _prev: ActionResult<{ id: string }> | null, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return runAdmin("coupons:write", async ({ actor, ip }) => {
    if (couponId && !(await db.coupon.findUnique({ where: { id: couponId }, select: { id: true } }))) return fail("This coupon no longer exists.");
    const discountType = str(fd, "discountType");
    // PERCENT values are whole percentages; FIXED values are entered in ₹ and stored in paise.
    const discountValue = discountType === "PERCENT" ? int(fd, "discountValue") : rupees(fd, "discountValue");
    const parsed = couponSchema.safeParse({
      code: normalizeCouponCode(str(fd, "code")),
      description: optStr(fd, "description"),
      discountType,
      discountValue: discountValue ?? NaN,
      minOrderValue: rupees(fd, "minOrderValue") ?? 0,
      maxDiscount: discountType === "PERCENT" ? rupees(fd, "maxDiscount") : null,
      startsAt: parseIstDateTime(str(fd, "startsAt")),
      expiresAt: parseIstDateTime(str(fd, "expiresAt")),
      usageLimit: int(fd, "usageLimit"),
      perUserLimit: int(fd, "perUserLimit"),
      isActive: bool(fd, "isActive"),
    });
    if (!parsed.success) return fromZod(parsed.error);
    const v = parsed.data;

    const clash = await db.coupon.findFirst({ where: { code: v.code, ...(couponId ? { NOT: { id: couponId } } : {}) }, select: { id: true } });
    if (clash) return fail("Please correct the highlighted fields.", { code: "A coupon with this code already exists" });

    let saved: { id: string };
    try {
      saved = couponId ? await db.coupon.update({ where: { id: couponId }, data: v, select: { id: true } }) : await db.coupon.create({ data: v, select: { id: true } });
    } catch (error) {
      if (error && typeof error === "object" && (error as { code?: unknown }).code === "P2002") return fail("Please correct the highlighted fields.", { code: "A coupon with this code already exists" });
      throw error;
    }
    await audit({
      actorId: actor.id,
      action: couponId ? "coupon.update" : "coupon.create",
      entityType: "Coupon",
      entityId: saved.id,
      metadata: { code: v.code, discountType: v.discountType, discountValue: v.discountValue, minOrderValue: v.minOrderValue, maxDiscount: v.maxDiscount, usageLimit: v.usageLimit, perUserLimit: v.perUserLimit, isActive: v.isActive },
      ipAddress: ip,
    });
    refresh();
    return ok({ id: saved.id }, couponId ? "Coupon saved" : `Coupon ${v.code} created`);
  });
}

export async function setCouponActive(couponId: string, active: boolean): Promise<ActionResult> {
  return runAdmin("coupons:write", async ({ actor, ip }) => {
    const coupon = await db.coupon.findUnique({ where: { id: couponId }, select: { code: true } });
    if (!coupon) return fail("Coupon not found.");
    await db.coupon.update({ where: { id: couponId }, data: { isActive: active } });
    await audit({ actorId: actor.id, action: active ? "coupon.activate" : "coupon.deactivate", entityType: "Coupon", entityId: couponId, metadata: { code: coupon.code }, ipAddress: ip });
    return ok(undefined, active ? `${coupon.code} activated` : `${coupon.code} deactivated`);
  });
}

/** Deletes a coupon that was never redeemed; redeemed coupons are deactivated to keep order history intact. */
export async function deleteCoupon(couponId: string): Promise<ActionResult<{ deactivated: boolean }>> {
  return runAdmin<{ deactivated: boolean }>("coupons:write", async ({ actor, ip }) => {
    const coupon = await db.coupon.findUnique({ where: { id: couponId }, select: { code: true, isActive: true, usedCount: true, _count: { select: { redemptions: true } } } });
    if (!coupon) return fail("Coupon not found.");
    if (coupon._count.redemptions > 0 || coupon.usedCount > 0) {
      if (coupon.isActive) {
        await db.coupon.update({ where: { id: couponId }, data: { isActive: false } });
        await audit({ actorId: actor.id, action: "coupon.deactivate", entityType: "Coupon", entityId: couponId, metadata: { code: coupon.code, reason: "delete requested on redeemed coupon" }, ipAddress: ip });
      }
      return ok({ deactivated: true }, `${coupon.code} has been redeemed, so it was deactivated instead of deleted`);
    }
    await db.$transaction(async (tx) => {
      await tx.coupon.delete({ where: { id: couponId } });
      await audit({ actorId: actor.id, action: "coupon.delete", entityType: "Coupon", entityId: couponId, metadata: { code: coupon.code }, ipAddress: ip }, tx);
    });
    return ok({ deactivated: false }, `${coupon.code} deleted`);
  });
}
