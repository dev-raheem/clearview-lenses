vi.mock("next/headers", async () => (await import("../support/next-mocks")).nextHeaders);
vi.mock("next/cache", async () => (await import("../support/next-mocks")).nextCache);
vi.mock("@/lib/auth/session", async () => (await import("../support/next-mocks")).session);

import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { addToCartAction } from "@/lib/actions/cart";
import { placeOrder } from "@/lib/services/orders";
import { applyCapturedPayment, confirmRazorpayCheckout, handleRazorpayWebhook, startRazorpayCheckout } from "@/lib/services/payments";
import { resetRequestState, setCurrentUser } from "../support/next-mocks";
import { ADDRESS, createUser, productBySlug } from "../support/factories";

const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET!;
/** Provider IDs must be unique across runs because the test database keeps earlier rows. */
const RUN = randomUUID().replace(/-/g, "").slice(0, 10);
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET!;

/** Fake Razorpay REST API: records orders and serves payments we register. */
function fakeRazorpay() {
  const payments = new Map<string, Record<string, unknown>>();
  let n = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    if (init?.method === "POST" && u.pathname === "/v1/orders") {
      const body = JSON.parse(String(init.body));
      return Response.json({ id: `order_FAKE${++n}${Date.now()}`, amount: body.amount, currency: "INR", receipt: body.receipt, status: "created" });
    }
    const m = /^\/v1\/payments\/([^/]+)(\/capture)?$/.exec(u.pathname);
    if (m && payments.has(m[1]!)) {
      const p = payments.get(m[1]!)!;
      if (m[2]) p.status = "captured";
      return Response.json(p);
    }
    return Response.json({ error: { description: "not found" } }, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { payments, fetchMock };
}

async function onlineOrder() {
  const user = await createUser();
  setCurrentUser(user);
  const p = await productBySlug("clearview-single-vision");
  await addToCartAction({ productId: p.id });
  const order = await placeOrder(user, { ...ADDRESS, paymentMethod: "RAZORPAY", idempotencyKey: randomUUID() });
  return { user, order };
}

const sign = (orderId: string, paymentId: string) => createHmac("sha256", KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");

beforeEach(() => resetRequestState());
afterEach(() => vi.unstubAllGlobals());

describe("Razorpay checkout", () => {
  it("creates a Razorpay order for the server-side total and marks paid only after verification", async () => {
    const rzp = fakeRazorpay();
    const { user, order } = await onlineOrder();
    const session = await startRazorpayCheckout(user, order.orderNumber);
    expect(session.amount).toBe(order.total);
    expect(session.keyId).toBe(process.env.RAZORPAY_KEY_ID);

    // Reuses the same Razorpay order on retry
    const again = await startRazorpayCheckout(user, order.orderNumber);
    expect(again.razorpayOrderId).toBe(session.razorpayOrderId);

    rzp.payments.set(`pay_OK1${RUN}`, { id: `pay_OK1${RUN}`, order_id: session.razorpayOrderId, amount: order.total, status: "authorized", method: "upi" });
    const result = await confirmRazorpayCheckout(user, { razorpayOrderId: session.razorpayOrderId, razorpayPaymentId: `pay_OK1${RUN}`, razorpaySignature: sign(session.razorpayOrderId, `pay_OK1${RUN}`) });
    expect(result).toEqual({ orderNumber: order.orderNumber, paid: true });

    const saved = await db.order.findUniqueOrThrow({ where: { id: order.orderId }, include: { payments: true } });
    expect(saved.paymentStatus).toBe("PAID");
    expect(saved.status).toBe("PRESCRIPTION_PENDING");
    expect(saved.payments[0]).toMatchObject({ status: "CAPTURED", providerPaymentId: `pay_OK1${RUN}`, method: "upi" });
  });

  it("rejects a forged client-side success", async () => {
    fakeRazorpay();
    const { user, order } = await onlineOrder();
    const session = await startRazorpayCheckout(user, order.orderNumber);
    await expect(
      confirmRazorpayCheckout(user, { razorpayOrderId: session.razorpayOrderId, razorpayPaymentId: `pay_FAKE${RUN}`, razorpaySignature: "0".repeat(64) }),
    ).rejects.toThrow(/could not verify/);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.orderId } })).paymentStatus).toBe("PENDING");
    expect(await db.auditLog.count({ where: { entityId: order.orderId, action: "payment.signature_invalid" } })).toBe(1);
  });

  it("does not let another customer confirm or start payment for someone else's order", async () => {
    fakeRazorpay();
    const { user, order } = await onlineOrder();
    const session = await startRazorpayCheckout(user, order.orderNumber);
    const other = await createUser();
    await expect(startRazorpayCheckout(other, order.orderNumber)).rejects.toThrow(/not found/i);
    await expect(confirmRazorpayCheckout(other, { razorpayOrderId: session.razorpayOrderId, razorpayPaymentId: `pay_X${RUN}`, razorpaySignature: sign(session.razorpayOrderId, `pay_X${RUN}`) })).rejects.toThrow(/not found/i);
  });

  it("refuses a captured amount that differs from the order total", async () => {
    fakeRazorpay();
    const { user, order } = await onlineOrder();
    const session = await startRazorpayCheckout(user, order.orderNumber);
    const r = await applyCapturedPayment({ providerOrderId: session.razorpayOrderId, providerPaymentId: `pay_LOW${RUN}`, amount: 100, method: "upi", source: "checkout" });
    expect(r).toMatchObject({ processed: false, reason: "amount_mismatch" });
    expect((await db.order.findUniqueOrThrow({ where: { id: order.orderId } })).paymentStatus).toBe("PENDING");
  });
});

describe("Razorpay webhooks", () => {
  function webhook(event: string, entity: Record<string, unknown>, eventId = `evt_${randomUUID()}`) {
    const body = JSON.stringify({ event, payload: { payment: { entity } } });
    return { body, eventId, signature: createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex") };
  }

  it("marks the order paid exactly once, even when replayed or racing the checkout callback", async () => {
    fakeRazorpay();
    const { user, order } = await onlineOrder();
    const session = await startRazorpayCheckout(user, order.orderNumber);
    const w = webhook("payment.captured", { id: `pay_WH1${RUN}`, order_id: session.razorpayOrderId, amount: order.total, status: "captured", method: "card" });

    expect(await handleRazorpayWebhook(w.body, w.signature, w.eventId)).toEqual({ status: 200, body: "OK" });
    expect(await handleRazorpayWebhook(w.body, w.signature, w.eventId)).toEqual({ status: 200, body: "Already processed" });
    // The checkout callback arriving later is a no-op
    const late = await applyCapturedPayment({ providerOrderId: session.razorpayOrderId, providerPaymentId: `pay_WH1${RUN}`, amount: order.total, method: "card", source: "checkout" });
    expect(late).toMatchObject({ processed: false, reason: "already_captured" });

    const saved = await db.order.findUniqueOrThrow({ where: { id: order.orderId }, include: { statusHistory: true } });
    expect(saved.paymentStatus).toBe("PAID");
    expect(saved.statusHistory.filter((h) => h.note === "Payment confirmed by Razorpay")).toHaveLength(1);
  });

  it("rejects bad signatures and handles failures and refunds", async () => {
    fakeRazorpay();
    const { user, order } = await onlineOrder();
    const session = await startRazorpayCheckout(user, order.orderNumber);

    const forged = webhook("payment.captured", { id: `pay_EVIL${RUN}`, order_id: session.razorpayOrderId, amount: order.total, status: "captured" });
    expect((await handleRazorpayWebhook(forged.body, "deadbeef", forged.eventId)).status).toBe(401);
    expect((await handleRazorpayWebhook(forged.body, null, forged.eventId)).status).toBe(401);

    const failed = webhook("payment.failed", { id: `pay_F1${RUN}`, order_id: session.razorpayOrderId, amount: order.total, status: "failed", error_code: "BAD_REQUEST_ERROR", error_description: "Payment declined" });
    expect((await handleRazorpayWebhook(failed.body, failed.signature, failed.eventId)).status).toBe(200);
    expect((await db.order.findUniqueOrThrow({ where: { id: order.orderId } })).paymentStatus).not.toBe("PAID");

    const captured = webhook("payment.captured", { id: `pay_OK2${RUN}`, order_id: session.razorpayOrderId, amount: order.total, status: "captured" });
    await handleRazorpayWebhook(captured.body, captured.signature, captured.eventId);

    const refundBody = JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: `rfnd_1${RUN}`, payment_id: `pay_OK2${RUN}`, amount: order.total } } } });
    const refundSig = createHmac("sha256", WEBHOOK_SECRET).update(refundBody).digest("hex");
    expect((await handleRazorpayWebhook(refundBody, refundSig, `evt_${randomUUID()}`)).status).toBe(200);
    const saved = await db.order.findUniqueOrThrow({ where: { id: order.orderId }, include: { payments: true } });
    expect(saved.paymentStatus).toBe("REFUNDED");
    expect(saved.payments[0]?.refundedAmount).toBe(order.total);
  });
});
