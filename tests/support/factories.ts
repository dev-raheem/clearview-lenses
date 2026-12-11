import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import type { UserRole } from "@/generated/prisma/enums";

export async function createUser(role: UserRole = "CUSTOMER", overrides: Partial<{ name: string; phone: string }> = {}): Promise<CurrentUser> {
  const id = randomUUID();
  const email = `${role.toLowerCase()}-${id.slice(0, 8)}@test.local`;
  const user = await db.user.create({
    data: { id, email, name: overrides.name ?? "Test User", emailVerified: true, role, phone: overrides.phone ?? "9876543210", isActive: true },
    select: { id: true, name: true, email: true, emailVerified: true, phone: true, role: true },
  });
  return user;
}

export async function productBySlug(slug: string) {
  const p = await db.product.findUniqueOrThrow({ where: { slug }, include: { lensOptions: { include: { lensOption: true } } } });
  const option = (code: string) => p.lensOptions.find((lo) => lo.lensOption.code === code)!;
  return { ...p, option };
}

export const ADDRESS = {
  fullName: "Asha Verma",
  phone: "9876543210",
  email: "asha@test.local",
  line1: "12 Hazratganj Road",
  line2: null,
  landmark: null,
  city: "Lucknow",
  state: "Uttar Pradesh" as const,
  pincode: "226001",
  customerNotes: null,
  saveAddress: false,
};

export const MANUAL_RX = {
  customerName: "Asha Verma",
  phone: "9876543210",
  email: "asha@test.local",
  right: { sph: -2.25, cyl: -0.5, axis: 180, add: null },
  left: { sph: -2, cyl: null, axis: null, add: null },
  pd: 63,
  pdRight: null,
  pdLeft: null,
  prescriptionDate: null,
  notes: null,
  consent: true as const,
};

/** 1×1 transparent PNG. */
export const PNG_BYTES = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"));
