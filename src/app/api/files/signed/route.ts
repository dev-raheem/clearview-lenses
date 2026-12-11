import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/security/signed-token";
import { readLocalPrivate } from "@/lib/storage";

/**
 * Local-storage equivalent of a Supabase signed URL: the token is HMAC-signed, scoped to one object
 * and expires after 60 seconds. It is only ever issued after an authorization check.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const payload = verifyToken<{ k: string; n: string | null; m: string | null }>(token);
  if (!payload || typeof payload.k !== "string") return NextResponse.json({ error: "Link expired" }, { status: 403 });
  try {
    const bytes = await readLocalPrivate(payload.k);
    const disposition = payload.n ? `attachment; filename="${payload.n.replace(/[^\w.\- ]/g, "_")}"` : "inline";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": payload.m ?? "application/octet-stream",
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        // Chrome will not render PDFs inside a sandboxed document, so the sandbox applies to images only.
        ...(payload.m?.startsWith("image/") ? { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } : {}),
        "X-Robots-Tag": "noindex",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
