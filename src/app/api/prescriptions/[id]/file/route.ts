import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { clientIp } from "@/lib/security/rate-limit";
import { getPrescriptionFileUrl } from "@/lib/services/prescriptions";

/**
 * Authorized access to a prescription file: checks owner / staff permission, audits the access and
 * redirects to a signed URL that expires after 60 seconds. File URLs are never exposed publicly.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/prescriptions/[id]/file">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await ctx.params;
  const download = new URL(request.url).searchParams.get("download") === "1";
  try {
    const url = await getPrescriptionFileUrl(user, id, { download, ipAddress: clientIp(request.headers) });
    const res = NextResponse.redirect(new URL(url, request.url), 302);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  } catch (error) {
    const message = error instanceof Error && error.name === "UserFacingError" ? error.message : "File unavailable";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}
