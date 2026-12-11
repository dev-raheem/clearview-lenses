import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { publicStorage } from "@/lib/storage";
import { detectFileType } from "@/lib/security/file-type";
import { isSameOrigin } from "@/lib/security/origin";
import { rateLimit } from "@/lib/security/rate-limit";
import { audit } from "@/lib/audit";

const MAX_BYTES = 5 * 1024 * 1024;

/** Admin image upload (product photos, banners, logo). Images only – type is detected from file bytes. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || !(can(user.role, "products:write") || can(user.role, "content:write") || can(user.role, "settings:write"))) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  const limit = await rateLimit("admin-media", user.id, { limit: 60, windowSeconds: 600 });
  if (!limit.allowed) return NextResponse.json({ error: "Too many uploads. Try again shortly." }, { status: 429 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const scope = form?.get("scope") === "content" ? "content" : "products";
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image must be 5 MB or smaller" }, { status: 413 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectFileType(bytes);
  if (!type || type.mime === "application/pdf") return NextResponse.json({ error: "Only JPG, PNG or WebP images are allowed" }, { status: 415 });

  const key = `${scope}/${new Date().toISOString().slice(0, 7)}/${randomBytes(12).toString("hex")}.${type.ext}`;
  const url = await publicStorage().put(key, bytes, type.mime);
  await audit({ actorId: user.id, action: "media.uploaded", entityType: "media", entityId: key, metadata: { size: file.size, mime: type.mime } });
  return NextResponse.json({ url });
}
