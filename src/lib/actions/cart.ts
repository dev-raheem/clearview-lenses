"use server";

import { headers } from "next/headers";
import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { resolveSelection } from "@/lib/pricing/engine";
import { normalizeCouponCode } from "@/lib/pricing/coupons";
import { getActiveCatalog, toPricingProduct } from "@/lib/services/catalog";
import { getCartRecord, priceCart, MAX_CART_LINES, MAX_QTY_PER_LINE, type CartRecord } from "@/lib/services/cart";
import { fail, ok, toActionError, UserFacingError, type ActionResult } from "./result";

const id = z.string().min(1).max(40);
const optId = id.nullable().optional();

async function guard(scope: string, max = 60) {
  const ip = clientIp(await headers());
  const r = await rateLimit(`cart:${scope}`, ip, { limit: max, windowSeconds: 60 });
  if (!r.allowed) throw new UserFacingError("You're doing that too quickly. Please wait a moment.");
}

async function requireCart(): Promise<CartRecord> {
  const cart = await getCartRecord({ create: true });
  if (!cart) throw new UserFacingError("We couldn't open your cart. Please refresh the page.");
  return cart;
}

async function findProduct(productId: string) {
  const catalog = await getActiveCatalog();
  const product = catalog.find((p) => p.id === productId);
  if (!product) throw new UserFacingError("This lens is no longer available.");
  if (product.stockStatus === "OUT_OF_STOCK") throw new UserFacingError("This lens is currently out of stock.");
  return product;
}

/** Validates that a prescription belongs to the signed-in user and is usable for an order. */
async function ownedPrescription(prescriptionId: string | null | undefined) {
  if (!prescriptionId) return null;
  const user = await getCurrentUser();
  if (!user) throw new UserFacingError("Please sign in to attach a saved prescription.");
  const rx = await db.prescription.findFirst({ where: { id: prescriptionId, userId: user.id }, select: { id: true, status: true } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  if (rx.status === "REJECTED") throw new UserFacingError("This prescription was rejected. Please upload a new one.");
  return rx.id;
}

function itemIn(cart: CartRecord, itemId: string) {
  const item = cart.items.find((i) => i.id === itemId);
  if (!item) throw new UserFacingError("This item is no longer in your cart.");
  return item;
}

// ───────────── Add ─────────────

const addSchema = z.object({
  productId: id,
  indexOptionId: optId,
  coatingOptionId: optId,
  quantity: z.coerce.number().int().min(1).max(MAX_QTY_PER_LINE).default(1),
  prescriptionId: optId,
});

export type AddToCartResult = ActionResult<{ count: number }>;

export async function addToCartAction(input: z.input<typeof addSchema>): Promise<AddToCartResult> {
  try {
    const parsed = addSchema.safeParse(input);
    if (!parsed.success) return fail("Invalid lens configuration.");
    await guard("add", 30);
    const d = parsed.data;

    const product = await findProduct(d.productId);
    // Throws ConfigurationError for options that don't belong to the product.
    const resolved = resolveSelection(toPricingProduct(product), { indexOptionId: d.indexOptionId, coatingOptionId: d.coatingOptionId });
    const prescriptionId = await ownedPrescription(d.prescriptionId);
    const cart = await requireCart();

    const indexOptionId = resolved.index?.lensOptionId ?? null;
    const coatingOptionId = resolved.coating?.lensOptionId ?? null;
    const same = cart.items.find(
      (i) => i.productId === product.id && i.indexOptionId === indexOptionId && i.coatingOptionId === coatingOptionId && (i.prescriptionId ?? null) === prescriptionId,
    );

    if (same) {
      await db.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(MAX_QTY_PER_LINE, same.quantity + d.quantity) } });
    } else {
      if (cart.items.length >= MAX_CART_LINES) throw new UserFacingError(`Your cart can hold up to ${MAX_CART_LINES} different lenses.`);
      await db.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          indexOptionId,
          coatingOptionId,
          quantity: d.quantity,
          prescriptionId,
          prescriptionMode: prescriptionId ? "ATTACHED" : "LATER",
        },
      });
    }
    const count = await db.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
    refresh();
    return ok({ count: count._sum.quantity ?? 0 }, "Added to cart");
  } catch (error) {
    return toActionError(error);
  }
}

// ───────────── Update ─────────────

export async function updateCartQuantityAction(itemId: string, quantity: number): Promise<ActionResult> {
  try {
    const q = z.number().int().min(0).max(MAX_QTY_PER_LINE).safeParse(quantity);
    if (!id.safeParse(itemId).success || !q.success) return fail("Invalid quantity.");
    await guard("update");
    const cart = await requireCart();
    const item = itemIn(cart, itemId);
    if (q.data === 0) await db.cartItem.delete({ where: { id: item.id } });
    else await db.cartItem.update({ where: { id: item.id }, data: { quantity: q.data } });
    refresh();
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeCartItemAction(itemId: string): Promise<ActionResult> {
  try {
    if (!id.safeParse(itemId).success) return fail("Invalid item.");
    await guard("update");
    const cart = await requireCart();
    const item = itemIn(cart, itemId);
    await db.cartItem.delete({ where: { id: item.id } });
    refresh();
    return ok(undefined, "Removed from cart");
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateCartConfigAction(itemId: string, config: { indexOptionId?: string | null; coatingOptionId?: string | null }): Promise<ActionResult> {
  try {
    const parsed = z.object({ indexOptionId: optId, coatingOptionId: optId }).safeParse(config);
    if (!id.safeParse(itemId).success || !parsed.success) return fail("Invalid lens configuration.");
    await guard("update");
    const cart = await requireCart();
    const item = itemIn(cart, itemId);
    const product = await findProduct(item.productId);
    const resolved = resolveSelection(toPricingProduct(product), parsed.data);
    await db.cartItem.update({
      where: { id: item.id },
      data: { indexOptionId: resolved.index?.lensOptionId ?? null, coatingOptionId: resolved.coating?.lensOptionId ?? null },
    });
    refresh();
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}

export async function setCartPrescriptionAction(itemId: string, prescriptionId: string | null): Promise<ActionResult> {
  try {
    if (!id.safeParse(itemId).success || (prescriptionId !== null && !id.safeParse(prescriptionId).success)) return fail("Invalid request.");
    await guard("update");
    const cart = await requireCart();
    const item = itemIn(cart, itemId);
    const rxId = await ownedPrescription(prescriptionId);
    await db.cartItem.update({ where: { id: item.id }, data: { prescriptionId: rxId, prescriptionMode: rxId ? "ATTACHED" : "LATER" } });
    refresh();
    return ok(undefined, rxId ? "Prescription attached" : "Prescription removed – you can add it after ordering");
  } catch (error) {
    return toActionError(error);
  }
}

// ───────────── Coupons ─────────────

export async function applyCouponAction(code: string): Promise<ActionResult> {
  try {
    const normalized = normalizeCouponCode(String(code ?? ""));
    if (!/^[A-Z0-9_-]{3,30}$/.test(normalized)) return fail("Enter a valid coupon code.");
    // Tighter limit to prevent coupon-code guessing.
    await guard("coupon", 10);
    const cart = await requireCart();
    const user = await getCurrentUser();
    await db.cart.update({ where: { id: cart.id }, data: { couponCode: normalized } });
    const priced = await priceCart({ ...cart, couponCode: normalized }, user?.id ?? null);
    if (!priced.coupon?.ok) {
      await db.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
      return fail(priced.coupon?.message ?? "This coupon cannot be applied.");
    }
    refresh();
    return ok(undefined, `Coupon ${normalized} applied`);
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeCouponAction(): Promise<ActionResult> {
  try {
    await guard("update");
    const cart = await requireCart();
    await db.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
    refresh();
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}
