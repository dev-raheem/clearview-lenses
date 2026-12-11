"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { authorizeUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/security/rate-limit";
import { checkoutSchema } from "@/lib/validation/address";
import { placeOrder } from "@/lib/services/orders";
import { fail, fromZod, toActionError, type ActionResult } from "./result";

export type PlaceOrderResult = ActionResult;

/**
 * Places an order from the signed-in customer's cart. Every amount is recomputed on the server –
 * the browser only provides the address, contact details and payment method.
 *
 * On success the action redirects to the order page. `refresh()` marks the dynamic data (the header's
 * cart count) as changed so the redirect response re-renders the shared layout too; because the
 * action redirects, /checkout itself – whose cart is now empty – is never re-rendered.
 */
export async function placeOrderAction(_prev: PlaceOrderResult | null, form: FormData): Promise<PlaceOrderResult> {
  let destination: string;
  try {
    const user = await authorizeUser();
    const limit = await rateLimit("checkout", user.id, { limit: 10, windowSeconds: 600 });
    if (!limit.allowed) return fail("Too many checkout attempts. Please wait a few minutes.");

    const str = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" ? v : undefined;
    };
    const parsed = checkoutSchema.safeParse({
      fullName: str("fullName"),
      phone: str("phone"),
      email: str("email"),
      line1: str("line1"),
      line2: str("line2") || null,
      landmark: str("landmark") || null,
      city: str("city"),
      state: str("state"),
      pincode: str("pincode"),
      paymentMethod: str("paymentMethod"),
      customerNotes: str("customerNotes") || null,
      saveAddress: form.get("saveAddress") === "on",
      idempotencyKey: str("idempotencyKey"),
    });
    if (!parsed.success) return fromZod(parsed.error);

    const order = await placeOrder(user, parsed.data);
    destination = `/account/orders/${encodeURIComponent(order.orderNumber)}?placed=1${order.paymentMethod === "RAZORPAY" ? "&pay=1" : ""}`;
  } catch (error) {
    return toActionError(error, "We couldn't place your order. Please try again.");
  }
  // Outside the try block: redirect() works by throwing.
  refresh();
  redirect(destination);
}
