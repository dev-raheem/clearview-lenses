"use server";

import { revalidatePath } from "next/cache";
import { runAdmin } from "@/lib/actions/admin";
import { fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { changeOrderStatus } from "@/lib/services/orders";
import { addOrderNote, updateTracking } from "@/lib/services/admin/orders";
import { orderNoteSchema, orderStatusChangeSchema, trackingSchema } from "@/lib/validation/admin/ops";
import { ORDER_STATUS_LABELS } from "@/lib/orders/status";

function text(fd: FormData, key: string): string | undefined {
  const v = fd.get(key);
  return typeof v === "string" ? v : undefined;
}

function refreshOrder(orderId: string) {
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/orders");
}

/** Moves an order through the state machine. Business-rule blockers come back as the error message. */
export async function changeStatusAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("orders:write", async ({ actor, ip }) => {
    const parsed = orderStatusChangeSchema.safeParse({ orderId: text(fd, "orderId"), to: text(fd, "to"), note: text(fd, "note") });
    if (!parsed.success) return fromZod(parsed.error);
    const order = await changeOrderStatus({ orderId: parsed.data.orderId, to: parsed.data.to, actorId: actor.id, note: parsed.data.note, ipAddress: ip });
    refreshOrder(order.id);
    return ok(undefined, `Order is now ${ORDER_STATUS_LABELS[order.status]}`);
  });
}

export async function addOrderNoteAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("orders:write", async ({ actor, ip }) => {
    const parsed = orderNoteSchema.safeParse({ orderId: text(fd, "orderId"), body: text(fd, "body") });
    if (!parsed.success) return fromZod(parsed.error);
    const order = await addOrderNote({ ...parsed.data, actorId: actor.id, ip });
    refreshOrder(order.id);
    return ok(undefined, "Note added");
  });
}

export async function updateTrackingAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("orders:write", async ({ actor, ip }) => {
    const parsed = trackingSchema.safeParse({
      orderId: text(fd, "orderId"),
      carrier: text(fd, "carrier"),
      trackingNumber: text(fd, "trackingNumber"),
      trackingUrl: text(fd, "trackingUrl"),
    });
    if (!parsed.success) return fromZod(parsed.error);
    const order = await updateTracking({ ...parsed.data, actorId: actor.id, ip });
    refreshOrder(order.id);
    return ok(undefined, "Tracking details saved");
  });
}
