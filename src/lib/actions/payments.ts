"use server";

import { authorizeUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/rate-limit";
import { confirmRazorpayCheckout, startRazorpayCheckout, recordPaymentFailure, type CheckoutSession } from "@/lib/services/payments";
import { fail, ok, toActionError, type ActionResult } from "./result";
import { z } from "zod";

export async function startPaymentAction(orderNumber: string): Promise<ActionResult<CheckoutSession>> {
  try {
    const user = await authorizeUser();
    const limit = await rateLimit("pay-start", user.id, { limit: 20, windowSeconds: 600 });
    if (!limit.allowed) return fail("Too many payment attempts. Please wait a few minutes.");
    return ok(await startRazorpayCheckout(user, String(orderNumber).slice(0, 40)));
  } catch (error) {
    return toActionError(error, "We couldn't start the payment. Please try again.");
  }
}

const confirmSchema = z.object({
  razorpayOrderId: z.string().regex(/^order_[A-Za-z0-9]+$/),
  razorpayPaymentId: z.string().regex(/^pay_[A-Za-z0-9]+$/),
  razorpaySignature: z.string().regex(/^[a-f0-9]{64}$/),
});

export async function confirmPaymentAction(input: z.infer<typeof confirmSchema>): Promise<ActionResult<{ orderNumber: string; paid: boolean }>> {
  try {
    const user = await authorizeUser();
    const parsed = confirmSchema.safeParse(input);
    if (!parsed.success) return fail("Invalid payment response.");
    return ok(await confirmRazorpayCheckout(user, parsed.data));
  } catch (error) {
    return toActionError(error, "We couldn't confirm the payment yet. If money was deducted, your order will update automatically within a few minutes.");
  }
}

export async function reportPaymentFailureAction(input: { razorpayOrderId: string; code?: string; description?: string }): Promise<ActionResult> {
  try {
    await authorizeUser();
    if (!/^order_[A-Za-z0-9]+$/.test(input.razorpayOrderId)) return fail("Invalid order");
    await recordPaymentFailure(input.razorpayOrderId, null, input.code?.slice(0, 60) ?? "checkout_failed", input.description?.slice(0, 200) ?? null);
    return ok();
  } catch (error) {
    return toActionError(error);
  }
}
