import { handleRazorpayWebhook } from "@/lib/services/payments";

/**
 * Razorpay webhook endpoint. Configure in the Razorpay dashboard:
 *   URL:    https://<your-domain>/api/webhooks/razorpay
 *   Secret: RAZORPAY_WEBHOOK_SECRET
 *   Events: payment.captured, payment.failed, order.paid, refund.processed
 *
 * The raw body is verified with HMAC-SHA256 before anything is trusted, and each event id is
 * recorded so retries are processed only once.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 256 * 1024) return new Response("Payload too large", { status: 413 });
  try {
    const result = await handleRazorpayWebhook(raw, request.headers.get("x-razorpay-signature"), request.headers.get("x-razorpay-event-id"));
    return new Response(result.body, { status: result.status, headers: { "Content-Type": "text/plain" } });
  } catch (error) {
    console.error("[razorpay-webhook]", error instanceof Error ? error.message : error);
    // 500 makes Razorpay retry later.
    return new Response("Error", { status: 500 });
  }
}
