import "server-only";
import { randomInt } from "node:crypto";
import { db, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { isRazorpayConfigured } from "@/lib/env";
import { sendEmail } from "@/lib/email/send";
import { UserFacingError } from "@/lib/actions/result";
import type { CurrentUser } from "@/lib/auth/session";
import type { CheckoutInput } from "@/lib/validation/address";
import { prescriptionDrivenStatus, transitionBlocker, ORDER_STATUS_LABELS } from "@/lib/orders/status";
import { Prisma } from "@/generated/prisma/client";
import type { OrderStatus, PrescriptionStatus } from "@/generated/prisma/enums";
import { getCartRecord, priceCart } from "./cart";
import { getSettings, isServiceablePincode } from "./settings";

const ORDER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateOrderNumber(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const ymd = `${String(ist.getUTCFullYear()).slice(2)}${String(ist.getUTCMonth() + 1).padStart(2, "0")}${String(ist.getUTCDate()).padStart(2, "0")}`;
  let suffix = "";
  for (let i = 0; i < 5; i++) suffix += ORDER_ALPHABET[randomInt(ORDER_ALPHABET.length)];
  return `CV${ymd}-${suffix}`;
}

function isUniqueViolation(error: unknown, field?: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  if (!field) return true;
  const target = (error.meta as { target?: string[] | string; driverAdapterError?: { cause?: { constraint?: { fields?: string[] } } } } | undefined);
  const fields = Array.isArray(target?.target) ? target!.target : [String(target?.target ?? "")];
  const adapterFields = target?.driverAdapterError?.cause?.constraint?.fields ?? [];
  return [...fields, ...adapterFields].some((f) => f.includes(field));
}

export type PlacedOrder = { orderId: string; orderNumber: string; paymentMethod: "RAZORPAY" | "COD"; total: number; status: OrderStatus };

/**
 * Creates an order from the signed-in customer's cart. All prices are recomputed on the server
 * from database records; nothing from the browser is trusted except the chosen address and
 * payment method.
 */
export async function placeOrder(user: CurrentUser, input: CheckoutInput): Promise<PlacedOrder> {
  const existing = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) {
    if (existing.userId !== user.id) throw new UserFacingError("This checkout session is no longer valid. Please refresh the page.");
    return { orderId: existing.id, orderNumber: existing.orderNumber, paymentMethod: existing.paymentMethod, total: existing.total, status: existing.status };
  }

  const settings = await getSettings();
  if (!isServiceablePincode(settings, input.pincode)) {
    throw new UserFacingError(`Sorry, we currently deliver only in ${settings.serviceLocations.join(", ")}. Please use a serviceable PIN code.`);
  }

  const cart = await getCartRecord({ create: false });
  if (!cart || cart.userId !== user.id || cart.items.length === 0) throw new UserFacingError("Your cart is empty.");
  const priced = await priceCart(cart, user.id);
  if (priced.blockingIssues.length > 0) throw new UserFacingError(priced.blockingIssues[0]!);
  if (priced.coupon && !priced.coupon.ok) throw new UserFacingError(`Coupon ${priced.coupon.code}: ${priced.coupon.message} Remove it to continue.`);
  if (priced.totals.total <= 0) throw new UserFacingError("Your order total is invalid.");

  if (input.paymentMethod === "COD") {
    if (!settings.codEnabled) throw new UserFacingError("Cash on Delivery is not available right now.");
    if (settings.codMaxOrderValue !== null && priced.totals.total > settings.codMaxOrderValue) {
      throw new UserFacingError("Cash on Delivery is not available for this order value. Please pay online.");
    }
  } else if (!settings.onlinePaymentEnabled || !isRazorpayConfigured()) {
    throw new UserFacingError("Online payment is not available right now. Please choose Cash on Delivery.");
  }

  const rxStatuses: (PrescriptionStatus | null)[] = priced.lines
    .filter((l) => l.product?.requiresPrescription)
    .map((l) => l.prescription?.status ?? null);
  const initialStatus: OrderStatus =
    input.paymentMethod === "RAZORPAY" ? "PAYMENT_PENDING" : rxStatuses.length ? prescriptionDrivenStatus(rxStatuses) : "PROCESSING";

  const couponRecord = priced.coupon?.ok ? await db.coupon.findUnique({ where: { code: priced.coupon.code } }) : null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const orderNumber = generateOrderNumber();
    try {
      const order = await db.$transaction(
        async (tx) => {
          if (couponRecord) {
            const reserved = await tx.$executeRaw`UPDATE "coupon" SET "usedCount" = "usedCount" + 1 WHERE "id" = ${couponRecord.id} AND "isActive" = true AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`;
            if (reserved !== 1) throw new UserFacingError("This coupon has just reached its usage limit. Please remove it and try again.");
            if (couponRecord.perUserLimit !== null) {
              const used = await tx.couponRedemption.count({ where: { couponId: couponRecord.id, userId: user.id } });
              if (used >= couponRecord.perUserLimit) throw new UserFacingError("You have already used this coupon.");
            }
          }

          // Only decrement stock for products that track a quantity (most Rx lenses are made to order).
          for (const line of priced.lines) {
            if (!line.product) continue;
            const updated = await tx.$executeRaw`UPDATE "product" SET "stockQuantity" = "stockQuantity" - ${line.quantity},
              "stockStatus" = (CASE WHEN "stockQuantity" - ${line.quantity} <= 0 THEN 'OUT_OF_STOCK' ELSE "stockStatus" END)::"StockStatus"
              WHERE "id" = ${line.product.id} AND "stockQuantity" IS NOT NULL AND "stockQuantity" >= ${line.quantity}`;
            if (updated === 0) {
              const p = await tx.product.findUnique({ where: { id: line.product.id }, select: { stockQuantity: true, name: true } });
              if (p && p.stockQuantity !== null) throw new UserFacingError(`Sorry, ${p.name} is out of stock in the requested quantity.`);
            }
          }

          const created = await tx.order.create({
            data: {
              orderNumber,
              userId: user.id,
              status: initialStatus,
              paymentStatus: "PENDING",
              paymentMethod: input.paymentMethod,
              subtotal: priced.totals.subtotal,
              discount: priced.totals.discount,
              shippingFee: priced.totals.shippingFee,
              taxIncluded: priced.totals.tax,
              total: priced.totals.total,
              couponCode: couponRecord?.code ?? null,
              shipName: input.fullName,
              shipPhone: input.phone,
              shipEmail: input.email,
              shipLine1: input.line1,
              shipLine2: input.line2 || null,
              shipLandmark: input.landmark || null,
              shipCity: input.city,
              shipState: input.state,
              shipPincode: input.pincode,
              customerNotes: input.customerNotes || null,
              idempotencyKey: input.idempotencyKey,
              items: {
                create: priced.lines.map((l) => ({
                  productId: l.product!.id,
                  productName: l.product!.name,
                  productSku: l.product!.sku,
                  productSlug: l.product!.slug,
                  brandName: l.product!.brandName,
                  lensType: l.product!.lensType,
                  indexLabel: l.index?.name ?? null,
                  coatingLabel: l.coating?.name ?? null,
                  imageUrl: l.product!.imageUrl,
                  unitPrice: l.unitPrice,
                  quantity: l.quantity,
                  lineTotal: l.lineTotal,
                  priceBreakdown: l.priceLines,
                  prescriptionMode: l.prescription ? "ATTACHED" : "LATER",
                  prescriptionId: l.prescription?.id ?? null,
                })),
              },
              statusHistory: { create: { fromStatus: null, toStatus: initialStatus, note: "Order placed", changedById: user.id } },
              payments:
                input.paymentMethod === "COD"
                  ? { create: { provider: "COD", amount: priced.totals.total, status: "CREATED" } }
                  : undefined,
            },
          });

          if (couponRecord) {
            await tx.couponRedemption.create({ data: { couponId: couponRecord.id, orderId: created.id, userId: user.id, discountAmount: priced.totals.discount } });
          }

          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });

          if (input.saveAddress) {
            const count = await tx.address.count({ where: { userId: user.id } });
            const duplicate = await tx.address.findFirst({ where: { userId: user.id, line1: input.line1, pincode: input.pincode } });
            if (!duplicate && count < 10) {
              await tx.address.create({
                data: {
                  userId: user.id,
                  fullName: input.fullName,
                  phone: input.phone,
                  line1: input.line1,
                  line2: input.line2 || null,
                  landmark: input.landmark || null,
                  city: input.city,
                  state: input.state,
                  pincode: input.pincode,
                  isDefault: count === 0,
                },
              });
            }
          }

          await audit({ actorId: user.id, action: "order.placed", entityType: "order", entityId: created.id, metadata: { orderNumber, total: created.total, paymentMethod: created.paymentMethod } }, tx);
          return created;
        },
        { isolationLevel: "ReadCommitted", timeout: 15_000 },
      );

      if (order.paymentMethod === "COD") await sendOrderConfirmation(order.id);
      return { orderId: order.id, orderNumber: order.orderNumber, paymentMethod: order.paymentMethod, total: order.total, status: order.status };
    } catch (error) {
      if (isUniqueViolation(error, "idempotencyKey")) {
        const again = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
        if (again && again.userId === user.id) {
          return { orderId: again.id, orderNumber: again.orderNumber, paymentMethod: again.paymentMethod, total: again.total, status: again.status };
        }
      }
      if (isUniqueViolation(error, "orderNumber")) continue;
      throw error;
    }
  }
  throw new Error("Could not allocate an order number");
}

export async function sendOrderConfirmation(orderId: string) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: { include: { prescription: { select: { status: true } } } } } });
  if (!order) return;
  await sendEmail({
    to: order.shipEmail,
    template: "orderConfirmation",
    userId: order.userId,
    related: { type: "order", id: order.id },
    data: {
      orderNumber: order.orderNumber,
      customerName: order.shipName,
      total: order.total,
      paymentMethod: order.paymentMethod,
      prescriptionPending: order.items.some((i) => !i.prescriptionId),
      items: order.items.map((i) => ({ name: i.productName, quantity: i.quantity, lineTotal: i.lineTotal, detail: [i.indexLabel, i.coatingLabel].filter(Boolean).join(" · ") })),
    },
  });
}

// ───────────── Customer queries ─────────────

export async function listOrdersForUser(userId: string) {
  return db.order.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      total: true,
      createdAt: true,
      items: { select: { productName: true, quantity: true, imageUrl: true } },
    },
  });
}

export async function getOrderForUser(userId: string, orderNumber: string) {
  return db.order.findFirst({
    where: { userId, orderNumber },
    include: {
      items: { include: { prescription: { select: { id: true, reference: true, status: true, customerMessage: true } } } },
      statusHistory: { orderBy: { createdAt: "asc" }, select: { id: true, toStatus: true, createdAt: true, note: true } },
      shipment: true,
      payments: { orderBy: { createdAt: "desc" }, select: { id: true, provider: true, status: true, amount: true, createdAt: true } },
    },
  });
}

// ───────────── Status changes ─────────────

async function itemPrescriptionStatuses(tx: Tx | typeof db, orderId: string): Promise<(PrescriptionStatus | null)[]> {
  const items = await tx.orderItem.findMany({
    where: { orderId },
    select: { prescriptionId: true, prescription: { select: { status: true } }, product: { select: { requiresPrescription: true } } },
  });
  return items.filter((i) => i.product?.requiresPrescription ?? true).map((i) => i.prescription?.status ?? null);
}

async function releaseOrderReservations(tx: Tx, orderId: string) {
  const redemption = await tx.couponRedemption.findUnique({ where: { orderId } });
  if (redemption) {
    await tx.couponRedemption.delete({ where: { id: redemption.id } });
    await tx.$executeRaw`UPDATE "coupon" SET "usedCount" = GREATEST("usedCount" - 1, 0) WHERE "id" = ${redemption.couponId}`;
  }
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { productId: true, quantity: true } });
  for (const item of items) {
    if (!item.productId) continue;
    await tx.$executeRaw`UPDATE "product" SET "stockQuantity" = "stockQuantity" + ${item.quantity},
      "stockStatus" = (CASE WHEN "stockStatus" = 'OUT_OF_STOCK' THEN 'IN_STOCK' ELSE "stockStatus" END)::"StockStatus"
      WHERE "id" = ${item.productId} AND "stockQuantity" IS NOT NULL`;
  }
}

export async function changeOrderStatus(input: { orderId: string; to: OrderStatus; actorId: string | null; note?: string | null; ipAddress?: string | null }) {
  const result = await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: input.orderId } });
    if (!order) throw new UserFacingError("Order not found.");
    if (order.status === input.to) return { order, changed: false };
    const blocker = transitionBlocker(order.status, input.to, {
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      itemPrescriptions: await itemPrescriptionStatuses(tx, order.id),
    });
    if (blocker) throw new UserFacingError(blocker);

    const data: Prisma.OrderUpdateInput = { status: input.to };
    if (input.to === "CANCELLED") {
      data.cancelledAt = new Date();
      await releaseOrderReservations(tx, order.id);
    }
    if (input.to === "DELIVERED") {
      data.deliveredAt = new Date();
      if (order.paymentMethod === "COD" && order.paymentStatus === "PENDING") {
        data.paymentStatus = "PAID";
        data.paidAt = new Date();
        await tx.payment.updateMany({ where: { orderId: order.id, provider: "COD" }, data: { status: "CAPTURED", verifiedAt: new Date() } });
      }
    }
    if (input.to === "REFUNDED") data.paymentStatus = "REFUNDED";
    if (input.to === "SHIPPED" || input.to === "OUT_FOR_DELIVERY") {
      await tx.shipment.upsert({
        where: { orderId: order.id },
        create: { orderId: order.id, status: input.to === "SHIPPED" ? "SHIPPED" : "OUT_FOR_DELIVERY", shippedAt: new Date() },
        update: { status: input.to === "SHIPPED" ? "SHIPPED" : "OUT_FOR_DELIVERY", shippedAt: new Date() },
      });
    }
    if (input.to === "DELIVERED") {
      await tx.shipment.upsert({ where: { orderId: order.id }, create: { orderId: order.id, status: "DELIVERED", deliveredAt: new Date() }, update: { status: "DELIVERED", deliveredAt: new Date() } });
    }

    const updated = await tx.order.update({ where: { id: order.id }, data });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: input.to, note: input.note || null, changedById: input.actorId } });
    await audit(
      { actorId: input.actorId, action: "order.status_changed", entityType: "order", entityId: order.id, metadata: { from: order.status, to: input.to, orderNumber: order.orderNumber }, ipAddress: input.ipAddress },
      tx,
    );
    return { order: updated, changed: true };
  });

  if (result.changed) await notifyStatusChange(result.order.id, input.to, input.note);
  return result.order;
}

async function notifyStatusChange(orderId: string, to: OrderStatus, note?: string | null) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { shipment: true } });
  if (!order) return;
  const base = { orderNumber: order.orderNumber, customerName: order.shipName };
  const common = { to: order.shipEmail, userId: order.userId, related: { type: "order", id: order.id } };
  if (to === "SHIPPED" || (to === "OUT_FOR_DELIVERY" && !order.shipment?.trackingNumber)) {
    await sendEmail({ ...common, template: "orderShipped", data: { ...base, carrier: order.shipment?.carrier, trackingNumber: order.shipment?.trackingNumber, trackingUrl: order.shipment?.trackingUrl } });
  } else if (to === "DELIVERED") {
    await sendEmail({ ...common, template: "orderDelivered", data: base });
  } else if (to === "CANCELLED") {
    await sendEmail({ ...common, template: "orderCancelled", data: { ...base, reason: note } });
  }
}

/**
 * Keeps order status in step with prescription verification. Called whenever a prescription
 * changes status or is attached to an order item. Only moves orders that are still in the
 * prescription stage; never moves an order backwards out of production.
 */
export async function syncOrdersForPrescription(prescriptionId: string, actorId: string | null) {
  const orders = await db.order.findMany({
    where: {
      items: { some: { prescriptionId } },
      status: { in: ["PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED"] },
    },
    select: { id: true },
  });
  for (const { id } of orders) await syncOrderPrescriptionStage(id, actorId);
}

export async function syncOrderPrescriptionStage(orderId: string, actorId: string | null) {
  await db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) return;
    if (!["PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED"].includes(order.status)) return;
    if (order.paymentMethod === "RAZORPAY" && order.paymentStatus !== "PAID") return;
    const statuses = await itemPrescriptionStatuses(tx, orderId);
    if (statuses.length === 0) return;
    const next = prescriptionDrivenStatus(statuses);
    if (next === order.status) return;
    await tx.order.update({ where: { id: orderId }, data: { status: next } });
    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: order.status, toStatus: next, note: `Prescription status updated (${ORDER_STATUS_LABELS[next]})`, changedById: actorId },
    });
  });
}

/** Customer attaches (or replaces) a prescription on an order item while the order is in the prescription stage. */
export async function attachPrescriptionToOrderItem(user: CurrentUser, input: { orderNumber: string; itemId: string; prescriptionId: string }) {
  const order = await db.order.findFirst({ where: { orderNumber: input.orderNumber, userId: user.id }, include: { items: true } });
  if (!order) throw new UserFacingError("Order not found.");
  if (!["PENDING", "PAYMENT_PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW"].includes(order.status)) {
    throw new UserFacingError("This order is already in production. Please contact support to change the prescription.");
  }
  const item = order.items.find((i) => i.id === input.itemId);
  if (!item) throw new UserFacingError("Order item not found.");
  const rx = await db.prescription.findFirst({ where: { id: input.prescriptionId, userId: user.id } });
  if (!rx) throw new UserFacingError("Prescription not found.");
  if (rx.status === "REJECTED") throw new UserFacingError("This prescription was rejected. Please submit a new one.");
  await db.orderItem.update({ where: { id: item.id }, data: { prescriptionId: rx.id, prescriptionMode: "ATTACHED" } });
  await audit({ actorId: user.id, action: "order.prescription_attached", entityType: "order", entityId: order.id, metadata: { itemId: item.id, prescriptionId: rx.id } });
  await syncOrderPrescriptionStage(order.id, user.id);
}

/** Public tracking lookup: requires both order number and the phone or email used on the order. */
export async function trackOrder(orderNumber: string, contact: string) {
  const normalized = contact.trim().toLowerCase();
  const digits = normalized.replace(/\D/g, "").slice(-10);
  const order = await db.order.findUnique({
    where: { orderNumber: orderNumber.trim().toUpperCase() },
    select: {
      orderNumber: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      createdAt: true,
      shipEmail: true,
      shipPhone: true,
      shipment: { select: { carrier: true, trackingNumber: true, trackingUrl: true, status: true } },
      statusHistory: { orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } },
      items: { select: { productName: true, quantity: true, prescription: { select: { status: true } }, prescriptionId: true } },
    },
  });
  if (!order) return null;
  const phoneMatch = digits.length === 10 && order.shipPhone.replace(/\D/g, "").endsWith(digits);
  const emailMatch = normalized.includes("@") && order.shipEmail.toLowerCase() === normalized;
  if (!phoneMatch && !emailMatch) return null;
  const { shipEmail: _e, shipPhone: _p, ...safe } = order;
  void _e;
  void _p;
  return safe;
}
