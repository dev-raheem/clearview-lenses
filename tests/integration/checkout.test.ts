vi.mock("next/headers", async () => (await import("../support/next-mocks")).nextHeaders);
vi.mock("next/cache", async () => (await import("../support/next-mocks")).nextCache);
vi.mock("@/lib/auth/session", async () => (await import("../support/next-mocks")).session);

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addToCartAction, applyCouponAction, removeCartItemAction, setCartPrescriptionAction, updateCartQuantityAction } from "@/lib/actions/cart";
import { getPricedCart, CART_COOKIE } from "@/lib/services/cart";
import { placeOrder } from "@/lib/services/orders";
import { createPrescription } from "@/lib/services/prescriptions";
import { cookieValue, resetRequestState, setCurrentUser } from "../support/next-mocks";
import { ADDRESS, createUser, MANUAL_RX, productBySlug } from "../support/factories";

const key = () => randomUUID();

beforeEach(() => resetRequestState());

describe("cart", () => {
  it("lets a guest build a cart priced on the server", async () => {
    const p = await productBySlug("clearview-single-vision");
    const res = await addToCartAction({ productId: p.id, indexOptionId: p.option("1.60").lensOptionId, coatingOptionId: p.option("BLUE").lensOptionId, quantity: 2 });
    expect(res).toMatchObject({ ok: true, data: { count: 2 } });
    expect(cookieValue(CART_COOKIE)).toBeTruthy();

    const cart = await getPricedCart();
    expect(cart?.lines).toHaveLength(1);
    // 1499 + 800 (1.60) + 600 (blue) per pair, from the database – not from the client
    expect(cart?.lines[0]?.unitPrice).toBe(289900);
    expect(cart?.totals.subtotal).toBe(579800);
  });

  it("merges repeated configurations and validates options against the product", async () => {
    const p = await productBySlug("clearview-blue-protect");
    await addToCartAction({ productId: p.id, quantity: 1 });
    await addToCartAction({ productId: p.id, quantity: 1 });
    expect((await getPricedCart())?.lines[0]?.quantity).toBe(2);

    const other = await productBySlug("clearview-single-vision");
    const bad = await addToCartAction({ productId: p.id, coatingOptionId: other.option("PHOTO").lensOptionId });
    expect(bad.ok).toBe(false);

    const missing = await addToCartAction({ productId: "nope" });
    expect(missing.ok).toBe(false);
  });

  it("updates and removes lines only within the visitor's own cart", async () => {
    const p = await productBySlug("clearview-single-vision");
    await addToCartAction({ productId: p.id });
    const line = (await getPricedCart())!.lines[0]!;
    expect((await updateCartQuantityAction(line.id, 3)).ok).toBe(true);
    expect((await getPricedCart())!.lines[0]!.quantity).toBe(3);

    // Another visitor cannot touch this line
    resetRequestState();
    expect((await removeCartItemAction(line.id)).ok).toBe(false);
  });

  it("merges a guest cart into the account cart on sign-in", async () => {
    const p = await productBySlug("clearview-single-vision");
    await addToCartAction({ productId: p.id });
    const user = await createUser();
    setCurrentUser(user);
    const cart = await getPricedCart();
    expect(cart?.lines).toHaveLength(1);
    expect((await db.cart.findUnique({ where: { userId: user.id } }))?.id).toBe(cart?.id);
  });

  it("only attaches the customer's own prescriptions", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const rx = await createPrescription(owner, MANUAL_RX, null);
    setCurrentUser(stranger);
    const p = await productBySlug("clearview-single-vision");
    await addToCartAction({ productId: p.id });
    const line = (await getPricedCart())!.lines[0]!;
    expect((await setCartPrescriptionAction(line.id, rx.id)).ok).toBe(false);
    expect((await addToCartAction({ productId: p.id, prescriptionId: rx.id })).ok).toBe(false);
  });
});

describe("placing orders", () => {
  async function cartFor(slug: string, opts: { quantity?: number; coupon?: string } = {}) {
    const user = await createUser();
    setCurrentUser(user);
    const p = await productBySlug(slug);
    const added = await addToCartAction({ productId: p.id, quantity: opts.quantity ?? 1 });
    expect(added.ok).toBe(true);
    if (opts.coupon) expect(await applyCouponAction(opts.coupon)).toMatchObject({ ok: true });
    return user;
  }

  it("creates a COD order from server-side prices, snapshots the items and empties the cart", async () => {
    const user = await cartFor("clearview-single-vision");
    const priced = (await getPricedCart())!;
    const order = await placeOrder(user, { ...ADDRESS, paymentMethod: "COD", idempotencyKey: key() });

    const saved = await db.order.findUniqueOrThrow({ where: { id: order.orderId }, include: { items: true, payments: true, statusHistory: true } });
    expect(saved.total).toBe(priced.totals.total);
    expect(saved.subtotal).toBe(149900);
    expect(saved.shippingFee).toBe(9900); // below the ₹1,999 free-shipping threshold
    expect(saved.status).toBe("PRESCRIPTION_PENDING"); // no prescription yet
    expect(saved.items[0]).toMatchObject({ productName: "ClearView Single Vision Lens", unitPrice: 149900, indexLabel: "1.50 Standard", prescriptionMode: "LATER" });
    expect(saved.payments[0]).toMatchObject({ provider: "COD", status: "CREATED", amount: saved.total });
    expect(saved.statusHistory).toHaveLength(1);
    expect((await getPricedCart())?.lines ?? []).toHaveLength(0);
    expect(await db.auditLog.count({ where: { entityId: order.orderId, action: "order.placed" } })).toBe(1);
  });

  it("is idempotent for a repeated submission", async () => {
    const user = await cartFor("clearview-single-vision");
    const idempotencyKey = key();
    const first = await placeOrder(user, { ...ADDRESS, paymentMethod: "COD", idempotencyKey });
    const second = await placeOrder(user, { ...ADDRESS, paymentMethod: "COD", idempotencyKey });
    expect(second.orderNumber).toBe(first.orderNumber);
    expect(await db.order.count({ where: { idempotencyKey } })).toBe(1);

    const intruder = await createUser();
    await expect(placeOrder(intruder, { ...ADDRESS, paymentMethod: "COD", idempotencyKey })).rejects.toThrow(/no longer valid/);
  });

  it("rejects delivery outside the serviceable area", async () => {
    const user = await cartFor("clearview-single-vision");
    await expect(placeOrder(user, { ...ADDRESS, pincode: "110001", paymentMethod: "COD", idempotencyKey: key() })).rejects.toThrow(/deliver only/);
  });

  it("enforces the COD order-value limit", async () => {
    const user = await cartFor("zeiss-progressive", { quantity: 2 }); // ₹37,980 > ₹25,000 COD limit
    await expect(placeOrder(user, { ...ADDRESS, paymentMethod: "COD", idempotencyKey: key() })).rejects.toThrow(/Cash on Delivery is not available/);
  });

  it("applies a coupon once per customer and records the redemption", async () => {
    const before = await db.coupon.findUniqueOrThrow({ where: { code: "WELCOME10" } });
    const user = await cartFor("clearview-progressive", { coupon: "welcome10" });
    const order = await placeOrder(user, { ...ADDRESS, paymentMethod: "COD", idempotencyKey: key() });
    const saved = await db.order.findUniqueOrThrow({ where: { id: order.orderId } });
    expect(saved.discount).toBe(49990); // 10% of ₹4,999 = ₹499.90
    expect(saved.couponCode).toBe("WELCOME10");
    expect((await db.coupon.findUniqueOrThrow({ where: { code: "WELCOME10" } })).usedCount).toBe(before.usedCount + 1);
    expect(await db.couponRedemption.count({ where: { orderId: order.orderId } })).toBe(1);

    // Same customer, second order: coupon refused
    const p = await productBySlug("clearview-progressive");
    await addToCartAction({ productId: p.id });
    expect((await applyCouponAction("WELCOME10")).ok).toBe(false);
  });

  it("starts online orders as payment pending and links verified prescriptions", async () => {
    const user = await cartFor("clearview-single-vision");
    const rx = await createPrescription(user, MANUAL_RX, null);
    const line = (await getPricedCart())!.lines[0]!;
    expect((await setCartPrescriptionAction(line.id, rx.id)).ok).toBe(true);
    const order = await placeOrder(user, { ...ADDRESS, paymentMethod: "RAZORPAY", idempotencyKey: key() });
    const saved = await db.order.findUniqueOrThrow({ where: { id: order.orderId }, include: { items: true } });
    expect(saved.status).toBe("PAYMENT_PENDING");
    expect(saved.paymentStatus).toBe("PENDING");
    expect(saved.items[0]?.prescriptionId).toBe(rx.id);
  });

  it("refuses an empty cart", async () => {
    const user = await createUser();
    setCurrentUser(user);
    await expect(placeOrder(user, { ...ADDRESS, paymentMethod: "COD", idempotencyKey: key() })).rejects.toThrow(/empty/);
  });
});
