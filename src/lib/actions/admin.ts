import "server-only";
import { headers } from "next/headers";
import { authorizeStaff, type CurrentUser } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/permissions";
import { clientIp } from "@/lib/security/rate-limit";
import { toActionError, type ActionResult } from "./result";

/**
 * Wraps every admin Server Action: re-checks the session and permission on the server (never
 * trusting the UI), passes the actor and IP, and converts errors into safe ActionResults.
 */
export async function runAdmin<T = undefined>(
  permission: Permission,
  fn: (ctx: { actor: CurrentUser; ip: string }) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    const actor = await authorizeStaff(permission);
    const ip = clientIp(await headers());
    return await fn({ actor, ip });
  } catch (error) {
    return toActionError(error);
  }
}

/** Reads a FormData field as a trimmed string ("" when missing). */
export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function optStr(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v === "" ? null : v;
}

export function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === "on" || v === "true" || v === "1";
}

/** Parses a rupee amount from a form field into paise. Returns null for empty input. */
export function rupees(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(/[,₹\s]/g, "");
  if (v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100);
}

export function int(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : NaN;
}
