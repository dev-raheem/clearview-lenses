import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/security/origin";
import { rateLimit } from "@/lib/security/rate-limit";
import { createPrescription } from "@/lib/services/prescriptions";
import { parsePrescriptionRequest } from "@/lib/services/prescription-request";

/** Create a prescription (manual entry or JPG/PNG/PDF upload). Signed-in customers only. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in to save your prescription securely." }, { status: 401 });

  const limit = await rateLimit("rx-create", user.id, { limit: 20, windowSeconds: 3600 });
  if (!limit.allowed) return NextResponse.json({ error: "Too many submissions. Please try again later." }, { status: 429 });

  const parsed = await parsePrescriptionRequest(request, { fileRequired: "auto" });
  if (!parsed.ok) return parsed.response;

  try {
    const rx = await createPrescription(user, parsed.details, parsed.file);
    return NextResponse.json({ id: rx.id, reference: rx.reference, status: rx.status }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "UserFacingError") return NextResponse.json({ error: error.message }, { status: 422 });
    console.error("[prescriptions] create failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "We couldn't save your prescription. Please try again." }, { status: 500 });
  }
}
