"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { changeStaffRole, inviteStaff, revokeInvitation, setStaffActive } from "@/lib/services/admin/staff";
import { staffInviteSchema, staffRoleSchema } from "@/lib/validation/admin/staff";

const idSchema = z.string().min(1).max(64);

export async function inviteStaffAction(_prev: ActionResult<{ manualUrl: string | null }> | null, fd: FormData): Promise<ActionResult<{ manualUrl: string | null }>> {
  return runAdmin<{ manualUrl: string | null }>("staff:manage", async ({ actor, ip }) => {
    const parsed = staffInviteSchema.safeParse({ email: str(fd, "email"), role: str(fd, "role") });
    if (!parsed.success) return fromZod(parsed.error);
    const res = await inviteStaff(actor, parsed.data, ip);
    refresh();
    return ok(
      { manualUrl: res.manualUrl },
      res.emailSent ? `Invitation sent to ${parsed.data.email}` : "Invitation created, but the email could not be sent – share the link securely.",
    );
  });
}

export async function revokeInvitationAction(id: string): Promise<ActionResult> {
  return runAdmin("staff:manage", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Invitation not found.");
    await revokeInvitation(actor, id, ip);
    return ok(undefined, "Invitation revoked");
  });
}

export async function changeStaffRoleAction(userId: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("staff:manage", async ({ actor, ip }) => {
    if (!idSchema.safeParse(userId).success) return fail("Staff member not found.");
    const role = staffRoleSchema.safeParse(str(fd, "role"));
    if (!role.success) return fail("Choose a staff role.", { role: "Choose a staff role" });
    await changeStaffRole(actor, userId, role.data, ip);
    refresh();
    return ok(undefined, "Role updated – it applies on their next request");
  });
}

export async function setStaffActiveAction(userId: string, active: boolean): Promise<ActionResult> {
  return runAdmin("staff:manage", async ({ actor, ip }) => {
    if (!idSchema.safeParse(userId).success) return fail("Staff member not found.");
    await setStaffActive(actor, userId, Boolean(active), ip);
    return ok(undefined, active ? "Account reactivated" : "Account deactivated and signed out everywhere");
  });
}
