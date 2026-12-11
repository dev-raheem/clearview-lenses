import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db, type Tx } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { calculateUnitPrice, ConfigurationError, type PrescriptionPowers } from "@/lib/pricing/engine";
import { evaluateCoupon, normalizeCouponCode } from "@/lib/pricing/coupons";
import { calculateTotals, type OrderTotals } from "@/lib/pricing/totals";
import { getActiveCatalog, getPricingRules, LENS_TYPE_LABELS, toPricingProduct, type CatalogProduct } from "./catalog";
import { getSettings } from "./settings";
import type { LensType, PrescriptionMode, PrescriptionStatus } from "@/generated/prisma/enums";

export const CART_COOKIE = "cv_cart";
export const MAX_QTY_PER_LINE = 10;
export const MAX_CART_LINES = 20;

export function hashCartToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      prescription: {
        select: { id: true, reference: true, status: true, userId: true, rightSph: true, rightCyl: true, leftSph: true, leftCyl: true },
      },
    },
  },
};

export type CartRecord = NonNullable<Awaited<ReturnType<typeof findCart>>>;

async function findCart(where: { userId: string } | { sessionHash: string }) {
  return db.cart.findUnique({ where: "userId" in where ? { userId: where.userId } : { sessionHash: where.sessionHash }, include: cartInclude });
}

async function mergeCarts(tx: Tx, fromCartId: string, toCartId: string) {
  const from = await tx.cartItem.findMany({ where: { cartId: fromCartId } });
  const existingCount = await tx.cartItem.count({ where: { cartId: toCartId } });
  let room = Math.max(0, MAX_CART_LINES - existingCount);
  for (const item of from) {
    if (room <= 0) break;
    // Guest carts never carry prescriptions (prescriptions always belong to an account).
    await tx.cartItem.create({
      data: {
        cartId: toCartId,
        productId: item.productId,
        indexOptionId: item.indexOptionId,
        coatingOptionId: item.coatingOptionId,
        quantity: item.quantity,
        prescriptionMode: "LATER",
      },
    });
    room--;
  }
  await tx.cart.delete({ where: { id: fromCartId } });
}

/**
 * Resolves the current visitor's cart. Signed-in users get their account cart; a guest cart
 * from the cookie is merged into it. Pass `create: true` only from Server Actions / Route
 * Handlers (it may set a cookie).
 */
export async function getCartRecord(opts: { create: boolean }): Promise<CartRecord | null> {
  const user = await getCurrentUser();
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  const guestHash = token ? hashCartToken(token) : null;

  if (user) {
    let cart = await findCart({ userId: user.id });
    if (guestHash) {
      const guest = await db.cart.findUnique({ where: { sessionHash: guestHash }, select: { id: true, userId: true, couponCode: true } });
      if (guest && !guest.userId) {
        if (cart) {
          await db.$transaction((tx) => mergeCarts(tx, guest.id, cart!.id));
        } else {
          await db.cart.update({ where: { id: guest.id }, data: { userId: user.id, sessionHash: null } });
          await db.cartItem.updateMany({ where: { cartId: guest.id }, data: { prescriptionId: null, prescriptionMode: "LATER" } });
        }
        cart = await findCart({ userId: user.id });
      }
    }
    if (!cart && opts.create) {
      await db.cart.create({ data: { userId: user.id } });
      cart = await findCart({ userId: user.id });
    }
    return cart;
  }

  if (guestHash) {
    const cart = await findCart({ sessionHash: guestHash });
    if (cart && !cart.userId) return cart;
  }
  if (!opts.create) return null;

  const newToken = randomBytes(24).toString("base64url");
  jar.set(CART_COOKIE, newToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  await db.cart.create({ data: { sessionHash: hashCartToken(newToken) } });
  return findCart({ sessionHash: hashCartToken(newToken) });
}

// ───────────── Pricing ─────────────

export type PricedLine = {
  id: string;
  product: { id: string; name: string; slug: string; sku: string; imageUrl: string | null; brandName: string; lensType: LensType; lensTypeLabel: string; requiresPrescription: boolean } | null;
  index: { id: string; name: string } | null;
  coating: { id: string; name: string } | null;
  quantity: number;
  unitPrice: number;
  compareAtPrice: number | null;
  lineTotal: number;
  priceLines: { label: string; amount: number }[];
  prescriptionMode: PrescriptionMode;
  prescription: { id: string; reference: string; status: PrescriptionStatus } | null;
  issues: string[];
  requiresQuote: boolean;
};

export type PricedCart = {
  id: string;
  lines: PricedLine[];
  totals: OrderTotals;
  coupon: { code: string; ok: boolean; message: string; discount: number } | null;
  itemCount: number;
  blockingIssues: string[];
  prescriptionsMissing: number;
};

export function powersOf(rx: { rightSph: number | null; rightCyl: number | null; leftSph: number | null; leftCyl: number | null } | null | undefined): PrescriptionPowers | null {
  if (!rx) return null;
  return { rightSph: rx.rightSph, rightCyl: rx.rightCyl, leftSph: rx.leftSph, leftCyl: rx.leftCyl };
}

export function priceLine(
  item: CartRecord["items"][number],
  product: CatalogProduct | undefined,
  rules: Awaited<ReturnType<typeof getPricingRules>>,
  userId: string | null,
): PricedLine {
  const issues: string[] = [];
  const prescription = item.prescription && item.prescription.userId === userId ? item.prescription : null;
  const base: PricedLine = {
    id: item.id,
    product: null,
    index: null,
    coating: null,
    quantity: item.quantity,
    unitPrice: 0,
    compareAtPrice: null,
    lineTotal: 0,
    priceLines: [],
    prescriptionMode: prescription ? "ATTACHED" : "LATER",
    prescription: prescription ? { id: prescription.id, reference: prescription.reference, status: prescription.status } : null,
    issues,
    requiresQuote: false,
  };
  if (!product) {
    issues.push("This lens is no longer available. Please remove it.");
    return base;
  }
  base.product = {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    imageUrl: product.images[0]?.url ?? null,
    brandName: product.brand.name,
    lensType: product.lensType,
    lensTypeLabel: LENS_TYPE_LABELS[product.lensType],
    requiresPrescription: product.requiresPrescription,
  };
  if (product.stockStatus === "OUT_OF_STOCK") issues.push("This lens is currently out of stock.");
  try {
    const price = calculateUnitPrice(toPricingProduct(product), { indexOptionId: item.indexOptionId, coatingOptionId: item.coatingOptionId }, rules, powersOf(prescription));
    base.index = price.index ? { id: price.index.lensOptionId, name: price.index.name } : null;
    base.coating = price.coating ? { id: price.coating.lensOptionId, name: price.coating.name } : null;
    base.unitPrice = price.unitPrice;
    base.compareAtPrice = price.compareAtPrice;
    base.lineTotal = price.unitPrice * item.quantity;
    base.priceLines = price.lines.map((l) => ({ label: l.label, amount: l.amount }));
    base.requiresQuote = price.requiresQuote;
    if (price.requiresQuote) issues.push("Your prescription needs a price confirmation for this lens. Request a quote and our optician will call you.");
  } catch (error) {
    if (error instanceof ConfigurationError) issues.push(error.message);
    else throw error;
  }
  if (prescription && (prescription.status === "REJECTED")) issues.push("The attached prescription was rejected. Please attach another one.");
  return base;
}

export async function priceCart(cart: CartRecord, userId: string | null): Promise<PricedCart> {
  const [catalog, rules, settings] = await Promise.all([getActiveCatalog(), getPricingRules(), getSettings()]);
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const lines = cart.items.map((item) => priceLine(item, byId.get(item.productId), rules, userId));
  const pricedForTotals = lines.filter((l) => l.product && l.unitPrice > 0);
  const subtotal = pricedForTotals.reduce((s, l) => s + l.lineTotal, 0);

  let coupon: PricedCart["coupon"] = null;
  let discount = 0;
  if (cart.couponCode) {
    const code = normalizeCouponCode(cart.couponCode);
    const record = await db.coupon.findUnique({ where: { code } });
    const userRedemptions = userId && record ? await db.couponRedemption.count({ where: { couponId: record.id, userId } }) : 0;
    const result = evaluateCoupon(record, { subtotal, now: new Date(), userRedemptions });
    if (result.ok) {
      discount = result.discount;
      coupon = { code, ok: true, message: `${code} applied`, discount };
    } else {
      coupon = { code, ok: false, message: result.reason, discount: 0 };
    }
  }

  const totals = calculateTotals(pricedForTotals.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity })), discount, settings);
  const blockingIssues = Array.from(new Set(lines.flatMap((l) => l.issues)));
  return {
    id: cart.id,
    lines,
    totals,
    coupon,
    itemCount: lines.reduce((s, l) => s + l.quantity, 0),
    blockingIssues,
    prescriptionsMissing: lines.filter((l) => l.product?.requiresPrescription && !l.prescription).length,
  };
}

export async function getPricedCart(): Promise<PricedCart | null> {
  const [cart, user] = await Promise.all([getCartRecord({ create: false }), getCurrentUser()]);
  if (!cart) return null;
  return priceCart(cart, user?.id ?? null);
}

export async function getCartCount(): Promise<number> {
  const cart = await getCartRecord({ create: false });
  return cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;
}
