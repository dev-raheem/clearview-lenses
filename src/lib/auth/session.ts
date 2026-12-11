import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { auth } from "./auth";
import { can, isStaffRole, type Permission } from "./permissions";
import type { UserRole } from "@/generated/prisma/enums";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phone: string | null;
  role: UserRole;
};

/**
 * Data Access Layer entry point. Reads the session cookie, validates it with Better Auth
 * and re-loads the user from the database so role changes and deactivation apply immediately.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  if (!session) return null;
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, emailVerified: true, phone: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  const { isActive: _ignored, ...rest } = user;
  void _ignored;
  return rest;
});

export async function requireUser(returnTo = "/account"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}

/** For admin pages. Redirects unauthenticated visitors to the admin login and unauthorized staff to the access-denied page. */
export async function requireStaff(permission?: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (!isStaffRole(user.role)) redirect("/admin/login?error=not_staff");
  if (permission && !can(user.role, permission)) redirect(`/admin/access-denied?need=${encodeURIComponent(permission)}`);
  return user;
}

export class AuthorizationError extends Error {
  constructor(message = "You are not allowed to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** For Server Actions and Route Handlers – throws instead of redirecting. */
export async function authorizeStaff(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role) || !can(user.role, permission)) throw new AuthorizationError();
  return user;
}

export async function authorizeUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthorizationError("Please sign in to continue.");
  return user;
}
