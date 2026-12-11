"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { indianMobile } from "@/lib/validation/address";
import { trackOrder } from "@/lib/services/orders";
import { ORDER_STATUS_LABELS } from "@/lib/orders/status";
import { fail, fromZod, ok, toActionError, type ActionResult } from "./result";

async function limit(scope: string, max: number, windowSeconds: number) {
  const ip = clientIp(await headers());
  const r = await rateLimit(scope, ip, { limit: max, windowSeconds });
  return r.allowed;
}

// ───────────── Newsletter ─────────────

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(200);

export async function subscribeNewsletterAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const parsed = emailSchema.safeParse(form.get("email"));
    if (!parsed.success) return fail(parsed.error.issues[0]!.message, { email: parsed.error.issues[0]!.message });
    if (!(await limit("newsletter", 5, 3600))) return fail("Too many attempts. Please try again later.");
    await db.newsletterSubscriber.upsert({
      where: { email: parsed.data },
      create: { email: parsed.data },
      update: { unsubscribedAt: null },
    });
    // Same response whether or not the address was already subscribed (no account enumeration).
    return ok(undefined, "Thanks for subscribing! We'll only email you about lens care tips and offers.");
  } catch (error) {
    return toActionError(error);
  }
}

// ───────────── Enquiries: quote, callback, contact ─────────────

const enquirySchema = z.object({
  type: z.enum(["QUOTE", "CALLBACK", "CONTACT"]),
  name: z.string().trim().min(2, "Enter your name").max(120),
  phone: indianMobile,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid email")]).optional(),
  message: z.string().trim().max(1000).optional(),
  productId: z.string().max(40).optional(),
  indexOptionId: z.string().max(40).optional(),
  coatingOptionId: z.string().max(40).optional(),
  prescriptionId: z.string().max(40).optional(),
  // Lens-finder answers (plain choices only – never prescription values)
  finder: z.string().max(600).optional(),
});

export async function submitEnquiryAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const raw = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string" && v !== "")) as Record<string, string>;
    const parsed = enquirySchema.safeParse(raw);
    if (!parsed.success) return fromZod(parsed.error);
    if (parsed.data.type === "CONTACT" && !parsed.data.message) return fail("Please enter your message.", { message: "Please enter your message" });
    if (!(await limit("enquiry", 6, 3600))) return fail("You've sent several requests recently. Please try again later or contact us on WhatsApp.");

    const user = await getCurrentUser();
    const d = parsed.data;

    let productId: string | null = null;
    if (d.productId) {
      const product = await db.product.findFirst({ where: { id: d.productId, isActive: true }, select: { id: true } });
      productId = product?.id ?? null;
    }
    // Only the owner can link a saved prescription to an enquiry.
    let prescriptionId: string | null = null;
    if (d.prescriptionId && user) {
      const rx = await db.prescription.findFirst({ where: { id: d.prescriptionId, userId: user.id }, select: { id: true } });
      prescriptionId = rx?.id ?? null;
    }
    let finder: unknown = null;
    if (d.finder) {
      try {
        finder = JSON.parse(d.finder);
      } catch {
        finder = null;
      }
    }

    await db.enquiry.create({
      data: {
        type: d.type,
        userId: user?.id ?? null,
        name: d.name,
        phone: d.phone,
        email: d.email || user?.email || null,
        message: d.message || null,
        productId,
        prescriptionId,
        configuration:
          d.indexOptionId || d.coatingOptionId || finder
            ? JSON.parse(JSON.stringify({ indexOptionId: d.indexOptionId ?? null, coatingOptionId: d.coatingOptionId ?? null, finder }))
            : undefined,
      },
    });

    const messages = {
      QUOTE: "Thanks! Our optician will review your requirement and call you with a price confirmation.",
      CALLBACK: "Thanks! Our lens expert will call you back shortly during business hours.",
      CONTACT: "Thanks for reaching out. We'll get back to you soon.",
    } as const;
    return ok(undefined, messages[d.type]);
  } catch (error) {
    return toActionError(error);
  }
}

// ───────────── Reviews ─────────────

const reviewSchema = z.object({
  productId: z.string().min(1).max(40),
  rating: z.coerce.number().int().min(1, "Choose a rating").max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(10, "Please write at least 10 characters").max(2000),
});

export async function submitReviewAction(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("Please sign in to write a review.");
    const parsed = reviewSchema.safeParse({
      productId: form.get("productId"),
      rating: form.get("rating"),
      title: form.get("title") || undefined,
      body: form.get("body"),
    });
    if (!parsed.success) return fromZod(parsed.error);
    if (!(await limit("review", 5, 3600))) return fail("Too many reviews submitted. Please try again later.");

    const product = await db.product.findFirst({ where: { id: parsed.data.productId, isActive: true }, select: { id: true } });
    if (!product) return fail("This product is no longer available.");

    const purchased = await db.orderItem.count({
      where: { productId: product.id, order: { userId: user.id, status: "DELIVERED" } },
    });

    await db.review.upsert({
      where: { productId_userId: { productId: product.id, userId: user.id } },
      create: {
        productId: product.id,
        userId: user.id,
        authorName: user.name,
        rating: parsed.data.rating,
        title: parsed.data.title || null,
        body: parsed.data.body,
        isVerifiedPurchase: purchased > 0,
      },
      // Editing a review sends it back for moderation.
      update: {
        rating: parsed.data.rating,
        title: parsed.data.title || null,
        body: parsed.data.body,
        status: "PENDING",
        isVerifiedPurchase: purchased > 0,
      },
    });
    return ok(undefined, "Thank you! Your review will appear once our team has approved it.");
  } catch (error) {
    return toActionError(error);
  }
}

// ───────────── Order tracking (guest-friendly) ─────────────

export type TrackedOrder = {
  orderNumber: string;
  status: string;
  statusLabel: string;
  paymentStatus: string;
  paymentMethod: string;
  createdAt: string;
  shipment: { carrier: string | null; trackingNumber: string | null; trackingUrl: string | null } | null;
  history: { status: string; label: string; at: string }[];
  items: { name: string; quantity: number; prescriptionStatus: string | null }[];
};

const trackSchema = z.object({
  orderNumber: z.string().trim().min(6, "Enter your order number").max(30),
  contact: z.string().trim().min(5, "Enter the email or mobile number used for the order").max(200),
});

export async function trackOrderAction(_prev: ActionResult<TrackedOrder> | null, form: FormData): Promise<ActionResult<TrackedOrder>> {
  try {
    const parsed = trackSchema.safeParse({ orderNumber: form.get("orderNumber"), contact: form.get("contact") });
    if (!parsed.success) return fromZod(parsed.error);
    if (!(await limit("track-order", 10, 600))) return fail("Too many attempts. Please wait a few minutes and try again.");
    const order = await trackOrder(parsed.data.orderNumber, parsed.data.contact);
    if (!order) return fail("We couldn't find an order with those details. Check the order number and the email or mobile number used at checkout.");
    return ok<TrackedOrder>({
      orderNumber: order.orderNumber,
      status: order.status,
      statusLabel: ORDER_STATUS_LABELS[order.status],
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      createdAt: order.createdAt.toISOString(),
      shipment: order.shipment ? { carrier: order.shipment.carrier, trackingNumber: order.shipment.trackingNumber, trackingUrl: order.shipment.trackingUrl } : null,
      history: order.statusHistory.map((h) => ({ status: h.toStatus, label: ORDER_STATUS_LABELS[h.toStatus], at: h.createdAt.toISOString() })),
      items: order.items.map((i) => ({ name: i.productName, quantity: i.quantity, prescriptionStatus: i.prescription?.status ?? null })),
    });
  } catch (error) {
    return toActionError(error);
  }
}
