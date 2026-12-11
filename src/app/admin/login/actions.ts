"use server";

import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { isStaffRole } from "@/lib/auth/permissions";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/security/rate-limit";

export async function checkStaffAccess(): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  const ip = clientIp(await headers());
  if (!user) return { ok: false };
  if (!isStaffRole(user.role)) {
    await audit({ actorId: user.id, action: "admin.login_denied", entityType: "user", entityId: user.id, ipAddress: ip });
    return { ok: false };
  }
  await audit({ actorId: user.id, action: "admin.login", entityType: "user", entityId: user.id, ipAddress: ip });
  return { ok: true };
}
