import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/security/origin";
import { rateLimit } from "@/lib/security/rate-limit";
import { updatePrescriptionByOwner } from "@/lib/services/prescriptions";
import { parsePrescriptionRequest } from "@/lib/services/prescription-request";

/** Owner updates a prescription that is pending or flagged for correction. */
export async function PUT(request: Request, ctx: RouteContext<"/api/prescriptions/[id]">) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limit = await rateLimit("rx-update", user.id, { limit: 30, windowSeconds: 3600 });
  if (!limit.allowed) return NextResponse.json({ error: "Too many submissions. Please try again later." }, { status: 429 });

  const { id } = await ctx.params;
  const parsed = await parsePrescriptionRequest(request, { fileRequired: false });
  if (!parsed.ok) return parsed.response;
  try {
    await updatePrescriptionByOwner(user, id, parsed.details, parsed.file);
    return NextResponse.json({ id });
  } catch (error) {
    if (error instanceof Error && error.name === "UserFacingError") return NextResponse.json({ error: error.message }, { status: 422 });
    console.error("[prescriptions] update failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "We couldn't update your prescription. Please try again." }, { status: 500 });
  }
}
