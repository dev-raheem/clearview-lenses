import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email/send";
import { UserFacingError } from "@/lib/actions/result";
import { assignableRoles, isStaffRole, ROLE_LABELS } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/auth/session";
import type { UserRole } from "@/generated/prisma/enums";

export const INVITE_TTL_HOURS = 72;

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function listStaff() {
  return db.user.findMany({
    where: { role: { not: "CUSTOMER" } },
    orderBy: [{ isActive: "desc" }, { role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
}

export async function listOpenInvitations() {
  return db.staffInvitation.findMany({
    where: { acceptedAt: null, revokedAt: null },
    orderBy: { createdAt: "desc" },
    include: { invitedBy: { select: { name: true } } },
  });
}

async function activeSuperAdminCount() {
  return db.user.count({ where: { role: "SUPER_ADMIN", isActive: true } });
}

export async function inviteStaff(actor: CurrentUser, input: { email: string; role: UserRole }, ip: string | null) {
  if (!assignableRoles(actor.role).includes(input.role)) throw new UserFacingError("You cannot assign that role.");
  const existing = await db.user.findUnique({ where: { email: input.email }, select: { role: true } });
  if (existing) {
    throw new UserFacingError(
      isStaffRole(existing.role) ? "This person is already a staff member." : "This email belongs to a customer account. Please invite a separate work email.",
    );
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);
  const invitation = await db.$transaction(async (tx) => {
    // Only one live invitation per email.
    await tx.staffInvitation.updateMany({ where: { email: input.email, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
    return tx.staffInvitation.create({ data: { email: input.email, role: input.role, tokenHash: hashInviteToken(token), invitedById: actor.id, expiresAt } });
  });

  const url = `${env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/admin/invite/${token}`;
  const delivery = await sendEmail({ to: input.email, template: "staffInvite", data: { url, roleLabel: ROLE_LABELS[input.role] }, related: { type: "staff_invitation", id: invitation.id } });
  await audit({ actorId: actor.id, action: "staff.invited", entityType: "staff_invitation", entityId: invitation.id, metadata: { email: input.email, role: input.role, emailSent: delivery.ok }, ipAddress: ip });

  // When email could not be delivered, the super admin gets the one-time link to share through a secure channel.
  return { emailSent: delivery.ok, manualUrl: delivery.ok ? null : url };
}

export async function revokeInvitation(actor: CurrentUser, id: string, ip: string | null) {
  const result = await db.staffInvitation.updateMany({ where: { id, acceptedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  if (result.count === 0) throw new UserFacingError("This invitation is no longer pending.");
  await audit({ actorId: actor.id, action: "staff.invitation_revoked", entityType: "staff_invitation", entityId: id, ipAddress: ip });
}

export async function changeStaffRole(actor: CurrentUser, userId: string, role: UserRole, ip: string | null) {
  if (userId === actor.id) throw new UserFacingError("You cannot change your own role.");
  if (!assignableRoles(actor.role).includes(role)) throw new UserFacingError("You cannot assign that role.");
  const target = await db.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true } });
  if (!target || !isStaffRole(target.role)) throw new UserFacingError("Staff member not found.");
  if (target.role === role) return;
  if (target.role === "SUPER_ADMIN" && target.isActive && (await activeSuperAdminCount()) <= 1) {
    throw new UserFacingError("At least one active Super Admin is required.");
  }
  await db.user.update({ where: { id: userId }, data: { role } });
  await audit({ actorId: actor.id, action: "staff.role_changed", entityType: "user", entityId: userId, metadata: { from: target.role, to: role }, ipAddress: ip });
}

export async function setStaffActive(actor: CurrentUser, userId: string, active: boolean, ip: string | null) {
  if (userId === actor.id) throw new UserFacingError("You cannot deactivate your own account.");
  const target = await db.user.findUnique({ where: { id: userId }, select: { role: true, isActive: true } });
  if (!target || !isStaffRole(target.role)) throw new UserFacingError("Staff member not found.");
  if (target.isActive === active) return;
  if (!active && target.role === "SUPER_ADMIN" && (await activeSuperAdminCount()) <= 1) {
    throw new UserFacingError("At least one active Super Admin is required.");
  }
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { isActive: active } });
    // Deactivation signs the person out everywhere immediately.
    if (!active) await tx.session.deleteMany({ where: { userId } });
  });
  await audit({ actorId: actor.id, action: active ? "staff.reactivated" : "staff.deactivated", entityType: "user", entityId: userId, ipAddress: ip });
}

export type InvitationLookup =
  | { status: "valid"; email: string; role: UserRole; expiresAt: Date }
  | { status: "invalid" | "expired" | "used" | "revoked" };

export async function lookupInvitation(token: string): Promise<InvitationLookup> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { status: "invalid" };
  const inv = await db.staffInvitation.findUnique({ where: { tokenHash: hashInviteToken(token) } });
  if (!inv) return { status: "invalid" };
  if (inv.acceptedAt) return { status: "used" };
  if (inv.revokedAt) return { status: "revoked" };
  if (inv.expiresAt < new Date()) return { status: "expired" };
  return { status: "valid", email: inv.email, role: inv.role, expiresAt: inv.expiresAt };
}

export async function acceptInvitation(token: string, input: { name: string; password: string }, ip: string | null) {
  const lookup = await lookupInvitation(token);
  if (lookup.status !== "valid") throw new UserFacingError("This invitation link is invalid or has expired. Ask your administrator for a new one.");
  const passwordHash = await hashPassword(input.password);
  const tokenHash = hashInviteToken(token);

  const userId = await db.$transaction(async (tx) => {
    const claimed = await tx.staffInvitation.updateMany({
      where: { tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1) throw new UserFacingError("This invitation has already been used.");
    const existing = await tx.user.findUnique({ where: { email: lookup.email }, select: { id: true } });
    if (existing) throw new UserFacingError("An account with this email already exists. Please contact your administrator.");
    const id = randomUUID();
    await tx.user.create({ data: { id, email: lookup.email, name: input.name, emailVerified: true, role: lookup.role } });
    await tx.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: passwordHash } });
    return id;
  });

  await audit({ actorId: userId, action: "staff.invitation_accepted", entityType: "user", entityId: userId, metadata: { role: lookup.role }, ipAddress: ip });
  return { email: lookup.email };
}
