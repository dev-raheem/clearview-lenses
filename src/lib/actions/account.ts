"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { authorizeUser } from "@/lib/auth/session";
import { attachPrescriptionToOrderItem, changeOrderStatus } from "@/lib/services/orders";
import { deletePrescriptionByOwner } from "@/lib/services/prescriptions";
import { addressSchema, indianMobile } from "@/lib/validation/address";
import { fail, fromZod, ok, toActionError, UserFacingError, type ActionResult } from "./result";

const MAX_ADDRESSES = 10;
const CUSTOMER_CANCELLABLE = ["PENDING", "PAYMENT_PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED"] as const;

const id = z.string().trim().min(1).max(64);
const orderNumber = z.string().trim().min(1).max(40);

// ───────────── Orders ─────────────

const attachSchema = z.object({ orderNumber, itemId: id, prescriptionId: id });

export async function attachPrescriptionAction(input: z.infer<typeof attachSchema>): Promise<ActionResult> {
  try {
    const user = await authorizeUser();
    const parsed = attachSchema.safeParse(input);
    if (!parsed.success) return fail("Please choose a prescription.");
    // Ownership of both the order and the prescription is enforced inside the service.
    await attachPrescriptionToOrderItem(user, parsed.data);
    revalidatePath("/account", "layout");
    refresh();
    return ok(undefined, "Prescription attached. Our optician will review it shortly.");
  } catch (error) {
    return toActionError(error, "We couldn't attach the prescription. Please try again.");
  }
}

export async function cancelOrderAction(input: { orderNumber: string }): Promise<ActionResult<{ refundToOriginalMethod: boolean }>> {
  try {
    const user = await authorizeUser();
    const parsed = orderNumber.safeParse(input?.orderNumber);
    if (!parsed.success) return fail("Order not found.");
    const order = await db.order.findFirst({
      where: { orderNumber: parsed.data, userId: user.id },
      select: { id: true, status: true, paymentMethod: true, paymentStatus: true },
    });
    if (!order) return fail("Order not found.");
    if (!(CUSTOMER_CANCELLABLE as readonly string[]).includes(order.status)) {
      throw new UserFacingError("This order can no longer be cancelled online. Please contact support.");
    }
    await changeOrderStatus({ orderId: order.id, to: "CANCELLED", actorId: user.id, note: "Cancelled by customer" });
    revalidatePath("/account", "layout");
    refresh();
    const refundToOriginalMethod = order.paymentMethod === "RAZORPAY" && order.paymentStatus === "PAID";
    return ok(
      { refundToOriginalMethod },
      refundToOriginalMethod ? "Order cancelled. Your refund will be processed to the original payment method." : "Order cancelled.",
    );
  } catch (error) {
    return toActionError(error, "We couldn't cancel the order. Please contact support.");
  }
}

// ───────────── Prescriptions ─────────────

export async function deletePrescriptionAction(input: { id: string }): Promise<ActionResult> {
  try {
    const user = await authorizeUser();
    const parsed = id.safeParse(input?.id);
    if (!parsed.success) return fail("Prescription not found.");
    // The service checks ownership and refuses prescriptions linked to orders.
    await deletePrescriptionByOwner(user, parsed.data);
    revalidatePath("/account", "layout");
    refresh();
    return ok(undefined, "Prescription deleted.");
  } catch (error) {
    return toActionError(error, "We couldn't delete the prescription. Please try again.");
  }
}

// ───────────── Addresses ─────────────

function str(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

export type AddressFormState = ActionResult<{ id: string }> | null;

export async function saveAddressAction(_prev: AddressFormState, formData: FormData): Promise<AddressFormState> {
  try {
    const user = await authorizeUser();
    const parsed = addressSchema.safeParse({
      label: str(formData, "label"),
      fullName: str(formData, "fullName") ?? "",
      phone: str(formData, "phone") ?? "",
      line1: str(formData, "line1") ?? "",
      line2: str(formData, "line2"),
      landmark: str(formData, "landmark"),
      city: str(formData, "city") ?? "",
      state: str(formData, "state") ?? "",
      pincode: str(formData, "pincode") ?? "",
      isDefault: formData.get("isDefault") === "on" || formData.get("isDefault") === "true",
    });
    if (!parsed.success) return fromZod(parsed.error);
    const { isDefault, ...data } = parsed.data;
    const addressId = str(formData, "id");

    const saved = await db.$transaction(async (tx) => {
      const count = await tx.address.count({ where: { userId: user.id } });
      if (addressId) {
        const existing = await tx.address.findFirst({ where: { id: addressId, userId: user.id }, select: { id: true, isDefault: true } });
        if (!existing) throw new UserFacingError("Address not found.");
        const makeDefault = Boolean(isDefault) || existing.isDefault;
        if (makeDefault && !existing.isDefault) await tx.address.updateMany({ where: { userId: user.id, isDefault: true }, data: { isDefault: false } });
        return tx.address.update({ where: { id: existing.id }, data: { ...data, label: data.label ?? null, line2: data.line2 ?? null, landmark: data.landmark ?? null, isDefault: makeDefault } });
      }
      if (count >= MAX_ADDRESSES) throw new UserFacingError(`You can save up to ${MAX_ADDRESSES} addresses. Delete one to add another.`);
      const makeDefault = Boolean(isDefault) || count === 0;
      if (makeDefault) await tx.address.updateMany({ where: { userId: user.id, isDefault: true }, data: { isDefault: false } });
      return tx.address.create({ data: { ...data, label: data.label ?? null, line2: data.line2 ?? null, landmark: data.landmark ?? null, isDefault: makeDefault, userId: user.id } });
    });

    revalidatePath("/account/addresses");
    refresh();
    return ok({ id: saved.id }, addressId ? "Address updated." : "Address saved.");
  } catch (error) {
    return toActionError(error, "We couldn't save the address. Please try again.");
  }
}

export async function deleteAddressAction(input: { id: string }): Promise<ActionResult> {
  try {
    const user = await authorizeUser();
    const parsed = id.safeParse(input?.id);
    if (!parsed.success) return fail("Address not found.");
    await db.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id: parsed.data, userId: user.id }, select: { id: true, isDefault: true } });
      if (!existing) throw new UserFacingError("Address not found.");
      await tx.address.delete({ where: { id: existing.id } });
      if (existing.isDefault) {
        const next = await tx.address.findFirst({ where: { userId: user.id }, orderBy: { updatedAt: "desc" }, select: { id: true } });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
    revalidatePath("/account/addresses");
    refresh();
    return ok(undefined, "Address deleted.");
  } catch (error) {
    return toActionError(error, "We couldn't delete the address. Please try again.");
  }
}

export async function setDefaultAddressAction(input: { id: string }): Promise<ActionResult> {
  try {
    const user = await authorizeUser();
    const parsed = id.safeParse(input?.id);
    if (!parsed.success) return fail("Address not found.");
    await db.$transaction(async (tx) => {
      const existing = await tx.address.findFirst({ where: { id: parsed.data, userId: user.id }, select: { id: true } });
      if (!existing) throw new UserFacingError("Address not found.");
      await tx.address.updateMany({ where: { userId: user.id, isDefault: true }, data: { isDefault: false } });
      await tx.address.update({ where: { id: existing.id }, data: { isDefault: true } });
    });
    revalidatePath("/account/addresses");
    refresh();
    return ok(undefined, "Default address updated.");
  } catch (error) {
    return toActionError(error, "We couldn't update the default address. Please try again.");
  }
}

// ───────────── Saved lens configurations ─────────────

export async function deleteSavedConfigurationAction(input: { id: string }): Promise<ActionResult> {
  try {
    const user = await authorizeUser();
    const parsed = id.safeParse(input?.id);
    if (!parsed.success) return fail("Saved lens not found.");
    const { count } = await db.savedConfiguration.deleteMany({ where: { id: parsed.data, userId: user.id } });
    if (count === 0) return fail("Saved lens not found.");
    revalidatePath("/account/saved");
    refresh();
    return ok(undefined, "Removed from saved lenses.");
  } catch (error) {
    return toActionError(error, "We couldn't remove the saved lens. Please try again.");
  }
}

// ───────────── Profile ─────────────

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(120),
  phone: z.union([z.literal(""), indianMobile]).transform((v) => (v === "" ? null : v)),
  marketingOptIn: z.boolean(),
});

export type ProfileFormState = ActionResult | null;

/** Customers may change only their name, phone and marketing preference – never role, status or email. */
export async function updateProfileAction(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  try {
    const user = await authorizeUser();
    const parsed = profileSchema.safeParse({
      name: typeof formData.get("name") === "string" ? formData.get("name") : "",
      phone: typeof formData.get("phone") === "string" ? String(formData.get("phone")).trim() : "",
      marketingOptIn: formData.get("marketingOptIn") === "on",
    });
    if (!parsed.success) return fromZod(parsed.error);
    await db.user.update({
      where: { id: user.id },
      data: { name: parsed.data.name, phone: parsed.data.phone, marketingOptIn: parsed.data.marketingOptIn },
    });
    await audit({ actorId: user.id, action: "account.profile_updated", entityType: "user", entityId: user.id });
    revalidatePath("/account", "layout");
    refresh();
    return ok(undefined, "Your details have been updated.");
  } catch (error) {
    return toActionError(error, "We couldn't update your details. Please try again.");
  }
}
