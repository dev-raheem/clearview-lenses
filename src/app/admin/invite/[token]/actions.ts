"use server";

import { headers } from "next/headers";
import { fail, fromZod, ok, toActionError, type ActionResult } from "@/lib/actions/result";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { acceptInvitation } from "@/lib/services/admin/staff";
import { acceptInviteSchema } from "@/lib/validation/admin/staff";

export async function acceptInviteAction(token: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  try {
    const ip = clientIp(await headers());
    const limit = await rateLimit("invite-accept", ip, { limit: 8, windowSeconds: 15 * 60 });
    if (!limit.allowed) return fail(`Too many attempts. Please try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.`);

    const field = (k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)) : "");
    const parsed = acceptInviteSchema.safeParse({ name: field("name"), password: field("password"), confirmPassword: field("confirmPassword") });
    if (!parsed.success) return fromZod(parsed.error);
    if (typeof token !== "string" || token.length > 200) return fail("This invitation link is invalid.");

    await acceptInvitation(token, { name: parsed.data.name, password: parsed.data.password }, ip);
    return ok(undefined, "Your account is ready – please sign in");
  } catch (error) {
    return toActionError(error);
  }
}
