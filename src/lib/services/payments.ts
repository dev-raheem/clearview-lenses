import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { env, isRazorpayConfigured } from "@/lib/env";
import { sendEmail } from "@/lib/email/send";
import { UserFacingError } from "@/lib/actions/result";
import { prescriptionDrivenStatus } from "@/lib/orders/status";
import {
  capturePayment,
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  type RazorpayPayment,
} from "@/lib/payments/razorpay";
import { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/session";
import { sendOrderConfirmation } from "./orders";

export type CheckoutSession = {
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  currency: "INR";
  orderNumber: string;
  prefill: { name: string; email: string; contact: string };
};

/** Creates (or reuses) a Razorpay order for an unpaid online order owned by the user. */
export async function startRazorpayCheckout(user: CurrentUser, orderNumber: string): Promise<CheckoutSession> {
  if (!isRazorpayConfigured()) throw new UserFacingError("Online payment is not configured.");
  const order = await db.order.findFirst({ where: { orderNumber, userId: user.id } });
  if (!order) throw new UserFacingError("Order not found.");
  if (order.paymentMethod !== "RAZORPAY") throw new UserFacingError("This order is not an online-payment order.");
  if (order.paymentStatus === "PAID") throw new UserFacingError("This order is already paid.");
  if (order.status === "CANCELLED") throw new UserFacingError("This order was cancelled.");

  let payment = await db.payment.findFirst({ where: { orderId: order.id, provider: "RAZORPAY", status: "CREATED", amount: order.total }, orderBy: { createdAt: "desc" } });
  if (!payment || !payment.providerOrderId) {
    const rzp = await createRazorpayOrder({ amount: order.total, receipt: order.orderNumber, notes: { orderId: order.id, orderNumber: order.orderNumber } });
    if (rzp.amount !== order.total) throw new Error("Razorpay order amount mismatch");
    payment = await db.payment.create({ data: { orderId: order.id, provider: "RAZORPAY", providerOrderId: rzp.id, amount: order.total, currency: "INR", status: "CREATED" } });
  }

  return {
    keyId: env().RAZORPAY_KEY_ID!,
    razorpayOrderId: payment.providerOrderId!,
    amount: order.total,
    currency: "INR",
    orderNumber: order.orderNumber,
    prefill: { name: order.shipName, email: order.shipEmail, contact: order.shipPhone },
  };
}

/**
 * Called after Razorpay Checkout returns. The browser's "success" is not trusted: we verify the
 * HMAC signature and then fetch the payment from Razorpay's API before marking anything paid.
 */
export async function confirmRazorpayCheckout(
  user: CurrentUser,
  input: { razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string },
): Promise<{ orderNumber: string; paid: boolean }> {
  const e = env();
  if (!e.RAZORPAY_KEY_SECRET) throw new UserFacingError("Online payment is not configured.");
  const payment = await db.payment.findUnique({ where: { providerOrderId: input.razorpayOrderId }, include: { order: true } });
  if (!payment || payment.order.userId !== user.id) throw new UserFacingError("Payment not found.");

  const signatureOk = verifyCheckoutSignature({ orderId: input.razorpayOrderId, paymentId: input.razorpayPaymentId, signature: input.razorpaySignature }, e.RAZORPAY_KEY_SECRET);
  if (!signatureOk) {
    await audit({ actorId: user.id, action: "payment.signature_invalid", entityType: "order", entityId: payment.orderId, metadata: { providerOrderId: input.razorpayOrderId } });
    throw new UserFacingError("We could not verify this payment. If money was deducted, it will be reconciled automatically – please contact support.");
  }

  let remote: RazorpayPayment = await fetchRazorpayPayment(input.razorpayPaymentId);
  if (remote.order_id !== input.razorpayOrderId) throw new UserFacingError("Payment does not belong to this order.");
  if (remote.status === "authorized") remote = await capturePayment(remote.id, payment.amount);
  if (remote.status !== "captured") {
    await recordPaymentFailure(input.razorpayOrderId, remote.id, remote.error_code ?? remote.status, remote.error_description ?? null);
    return { orderNumber: payment.order.orderNumber, paid: false };
  }
  await applyCapturedPayment({ providerOrderId: input.razorpayOrderId, providerPaymentId: remote.id, amount: remote.amount, method: remote.method ?? null, source: "checkout" });
  return { orderNumber: payment.order.orderNumber, paid: true };
}

/**
 * Idempotent: safe to call from both the checkout callback and the webhook, in any order and any
 * number of times. Only the first call that flips the payment to CAPTURED updates the order.
 */
export async function applyCapturedPayment(input: { providerOrderId: string; providerPaymentId: string; amount: number; method: string | null; source: "checkout" | "webhook" }) {
  const outcome = await db.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { providerOrderId: input.providerOrderId }, include: { order: true } });
    if (!payment) return { processed: false as const, reason: "unknown_order" };
    if (input.amount !== payment.amount) {
      await audit({ action: "payment.amount_mismatch", entityType: "order", entityId: payment.orderId, metadata: { expected: payment.amount, received: input.amount, source: input.source } }, tx);
      return { processed: false as const, reason: "amount_mismatch" };
    }
    const flipped = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: "CAPTURED" } },
      data: { status: "CAPTURED", providerPaymentId: input.providerPaymentId, method: input.method, verifiedAt: new Date(), errorCode: null, errorDescription: null },
    });
    if (flipped.count === 0) return { processed: false as const, reason: "already_captured" };

    const order = payment.order;
    let nextStatus = order.status;
    if (order.status === "PAYMENT_PENDING" || order.status === "PENDING") {
      const items = await tx.orderItem.findMany({ where: { orderId: order.id }, select: { prescription: { select: { status: true } }, product: { select: { requiresPrescription: true } } } });
      const rx = items.filter((i) => i.product?.requiresPrescription ?? true).map((i) => i.prescription?.status ?? null);
      nextStatus = rx.length ? prescriptionDrivenStatus(rx) : "PAID";
    }
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus: "PAID", paidAt: new Date(), status: nextStatus } });
    if (nextStatus !== order.status) {
      await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: nextStatus, note: "Payment confirmed by Razorpay" } });
    }
    await audit({ action: "payment.captured", entityType: "order", entityId: order.id, metadata: { providerPaymentId: input.providerPaymentId, amount: input.amount, source: input.source } }, tx);
    return { processed: true as const, orderId: order.id, orderNumber: order.orderNumber, email: order.shipEmail, name: order.shipName, userId: order.userId, amount: payment.amount };
  });

  if (outcome.processed) {
    await sendEmail({ to: outcome.email, template: "paymentConfirmation", userId: outcome.userId, related: { type: "order", id: outcome.orderId }, data: { orderNumber: outcome.orderNumber, customerName: outcome.name, amount: outcome.amount } });
    await sendOrderConfirmation(outcome.orderId);
  }
  return outcome;
}

export async function recordPaymentFailure(providerOrderId: string, providerPaymentId: string | null, code: string | null, description: string | null) {
  const payment = await db.payment.findUnique({ where: { providerOrderId } });
  if (!payment || payment.status === "CAPTURED") return;
  await db.payment.update({
    where: { id: payment.id },
    data: { status: "FAILED", errorCode: code?.slice(0, 100) ?? null, errorDescription: description?.slice(0, 300) ?? null, providerPaymentId: providerPaymentId ?? undefined },
  }).catch(async (error) => {
    // providerPaymentId may already be used by another row – record failure without it
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED", errorCode: code?.slice(0, 100) ?? null } });
    } else throw error;
  });
}

type WebhookPayload = {
  event: string;
  payload: {
    payment?: { entity: RazorpayPayment };
    refund?: { entity: { id: string; payment_id: string; amount: number; status: string } };
    order?: { entity: { id: string } };
  };
};

export type WebhookResult = { status: number; body: string };

/** Razorpay webhook processing with signature verification and event de-duplication. */
export async function handleRazorpayWebhook(rawBody: string, signature: string | null, eventId: string | null): Promise<WebhookResult> {
  const secret = env().RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return { status: 503, body: "Webhook secret not configured" };
  if (!verifyWebhookSignature(rawBody, signature, secret)) return { status: 401, body: "Invalid signature" };

  let event: WebhookPayload;
  try {
    event = JSON.parse(rawBody) as WebhookPayload;
  } catch {
    return { status: 400, body: "Invalid JSON" };
  }

  const dedupeId = eventId ?? `${event.event}:${event.payload.payment?.entity.id ?? event.payload.refund?.entity.id ?? "unknown"}`;
  try {
    await db.webhookEvent.create({ data: { provider: "razorpay", eventId: dedupeId, type: event.event } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await db.webhookEvent.findUnique({ where: { provider_eventId: { provider: "razorpay", eventId: dedupeId } } });
      if (existing?.processedAt) return { status: 200, body: "Already processed" };
    } else throw error;
  }

  const p = event.payload.payment?.entity;
  switch (event.event) {
    case "payment.captured":
    case "order.paid":
      if (p && p.status === "captured") {
        await applyCapturedPayment({ providerOrderId: p.order_id, providerPaymentId: p.id, amount: p.amount, method: p.method ?? null, source: "webhook" });
      }
      break;
    case "payment.failed":
      if (p) await recordPaymentFailure(p.order_id, p.id, p.error_code ?? "failed", p.error_description ?? null);
      break;
    case "refund.processed": {
      const r = event.payload.refund?.entity;
      if (r) {
        const payment = await db.payment.findUnique({ where: { providerPaymentId: r.payment_id } });
        if (payment) {
          const refunded = Math.min(payment.amount, payment.refundedAmount + r.amount);
          await db.payment.update({ where: { id: payment.id }, data: { refundedAmount: refunded, status: refunded >= payment.amount ? "REFUNDED" : payment.status } });
          await db.order.update({ where: { id: payment.orderId }, data: { paymentStatus: refunded >= payment.amount ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
          await audit({ action: "payment.refunded", entityType: "order", entityId: payment.orderId, metadata: { refundId: r.id, amount: r.amount } });
        }
      }
      break;
    }
    default:
      break;
  }

  await db.webhookEvent.update({ where: { provider_eventId: { provider: "razorpay", eventId: dedupeId } }, data: { processedAt: new Date() } });
  return { status: 200, body: "OK" };
}
