import { createHmac } from "node:crypto";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/security/signed-token";

/**
 * Razorpay REST integration (https://razorpay.com/docs/api/). Uses fetch directly – no SDK.
 * Card data never touches our servers: Razorpay Checkout collects it.
 */

const API = "https://api.razorpay.com/v1";

function credentials() {
  const e = env();
  if (!e.RAZORPAY_KEY_ID || !e.RAZORPAY_KEY_SECRET) throw new Error("Razorpay is not configured (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).");
  return { keyId: e.RAZORPAY_KEY_ID, keySecret: e.RAZORPAY_KEY_SECRET };
}

async function call<T>(method: "GET" | "POST", pathname: string, body?: unknown): Promise<T> {
  const { keyId, keySecret } = credentials();
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) throw new Error(`Razorpay ${method} ${pathname} failed (${res.status}): ${json.error?.description ?? "unknown error"}`);
  return json;
}

export type RazorpayOrder = { id: string; amount: number; currency: string; receipt: string; status: string };
export type RazorpayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
};

export function createRazorpayOrder(input: { amount: number; receipt: string; notes?: Record<string, string> }) {
  return call<RazorpayOrder>("POST", "/orders", { amount: input.amount, currency: "INR", receipt: input.receipt, notes: input.notes, payment_capture: 1 });
}

export function fetchRazorpayPayment(paymentId: string) {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Error("Invalid payment id");
  return call<RazorpayPayment>("GET", `/payments/${paymentId}`);
}

export function capturePayment(paymentId: string, amount: number) {
  return call<RazorpayPayment>("POST", `/payments/${paymentId}/capture`, { amount, currency: "INR" });
}

export function refundPayment(paymentId: string, amount: number) {
  return call<{ id: string; amount: number; status: string }>("POST", `/payments/${paymentId}/refund`, { amount });
}

/** Verifies the signature returned to the browser by Razorpay Checkout: HMAC_SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(input: { orderId: string; paymentId: string; signature: string }, keySecret: string): boolean {
  const expected = createHmac("sha256", keySecret).update(`${input.orderId}|${input.paymentId}`).digest("hex");
  return safeEqual(expected, input.signature);
}

/** Verifies X-Razorpay-Signature on webhooks: HMAC_SHA256(raw_body, webhook_secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null, webhookSecret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}
