import type { UserRole } from "@/generated/prisma/enums";

/**
 * Least-privilege permission matrix. This is the single source of truth for staff
 * authorization. Every admin page, Server Action and Route Handler checks it on the
 * server – the UI only uses it to hide controls.
 */
export const PERMISSIONS = [
  "dashboard:view",
  "reports:view",
  "products:read",
  "products:write",
  "catalog:write", // brands, categories, lens options, pricing rules
  "orders:read",
  "orders:write",
  "customers:read",
  "customers:write",
  "customers:pii", // full contact details
  "prescriptions:status", // see verification status only
  "prescriptions:read", // see prescription values
  "prescriptions:review", // change verification status
  "prescriptions:files", // open/download prescription files
  "coupons:read",
  "coupons:write",
  "payments:read",
  "shipping:write",
  "reviews:moderate",
  "content:write",
  "enquiries:manage",
  "staff:manage",
  "settings:write",
  "audit:view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  CUSTOMER: new Set(),
  SUPER_ADMIN: ALL,
  ADMIN: new Set(PERMISSIONS.filter((p) => p !== "staff:manage" && p !== "prescriptions:read" && p !== "prescriptions:files" && p !== "prescriptions:review")),
  ORDER_MANAGER: new Set<Permission>([
    "dashboard:view",
    "orders:read",
    "orders:write",
    "customers:read",
    "customers:write",
    "customers:pii",
    "prescriptions:status",
    "payments:read",
    "enquiries:manage",
    "products:read",
  ]),
  PRESCRIPTION_VERIFIER: new Set<Permission>([
    "dashboard:view",
    "prescriptions:status",
    "prescriptions:read",
    "prescriptions:review",
    "prescriptions:files",
    "orders:read",
  ]),
  PRODUCT_MANAGER: new Set<Permission>([
    "dashboard:view",
    "products:read",
    "products:write",
    "catalog:write",
    "reviews:moderate",
    "content:write",
  ]),
};

export const STAFF_ROLES = ["SUPER_ADMIN", "ADMIN", "ORDER_MANAGER", "PRESCRIPTION_VERIFIER", "PRODUCT_MANAGER"] as const satisfies readonly UserRole[];

export const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: "Customer",
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  ORDER_MANAGER: "Order Manager",
  PRESCRIPTION_VERIFIER: "Prescription Verifier",
  PRODUCT_MANAGER: "Product Manager",
};

export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  return !!role && role !== "CUSTOMER" && role in ROLE_PERMISSIONS;
}

export function can(role: UserRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function canAny(role: UserRole | null | undefined, permissions: Permission[]): boolean {
  return permissions.some((p) => can(role, p));
}

/** Roles a given actor may assign. Only super admins manage staff, and nobody can mint another super admin from the UI except a super admin. */
export function assignableRoles(actorRole: UserRole): UserRole[] {
  if (actorRole !== "SUPER_ADMIN") return [];
  return [...STAFF_ROLES];
}
