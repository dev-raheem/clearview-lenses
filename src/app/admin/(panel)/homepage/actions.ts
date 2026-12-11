"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { bool, int, optStr, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";
import { createBanner, deleteBanner, isContentKey, resetContentBlock, saveContentBlock, setBannerActive, updateBanner } from "@/lib/services/admin/content";
import { bannerSchema } from "@/lib/validation/admin/content";

const idSchema = z.string().min(1).max(64);

/** Paths that may receive an uploaded image (from ImageUploader hidden inputs named `img:<path>`). */
const IMAGE_PATH = /^(imageUrl|cards\.[0-3]\.imageUrl)$/;
/** Link fields: only same-site paths or https URLs – never javascript:, data: or protocol-relative URLs. */
const LINK_FIELDS = new Set(["primaryCtaHref", "secondaryCtaHref", "href"]);

function firstUrl(raw: FormDataEntryValue | null): string {
  if (typeof raw !== "string") return "";
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && typeof parsed[0] === "string" ? parsed[0] : "";
  } catch {
    return "";
  }
}

function setPath(target: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split(".");
  let node: unknown = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    const next = (node as Record<string | number, unknown>)?.[key];
    if (next === null || typeof next !== "object") return;
    node = next;
  }
  (node as Record<string, unknown>)[parts[parts.length - 1]] = value;
}

function unsafeLinks(value: unknown, path: string[] = []): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => unsafeLinks(v, [...path, String(i)]));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => {
      if (LINK_FIELDS.has(k) && typeof v === "string") {
        const ok = v === "" || (v.startsWith("/") && !v.startsWith("//")) || /^https:\/\/[^\s]+$/.test(v);
        return ok ? [] : [[...path, k].join(".")];
      }
      return unsafeLinks(v, [...path, k]);
    });
  }
  return [];
}

export async function saveContentBlockAction(key: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    if (!isContentKey(key)) return fail("Unknown content section.");
    let data: unknown;
    try {
      data = JSON.parse(str(fd, "data"));
    } catch {
      return fail("The form could not be read. Please reload and try again.");
    }
    if (!data || typeof data !== "object") return fail("The form could not be read. Please reload and try again.");

    for (const [name, value] of fd.entries()) {
      if (!name.startsWith("img:")) continue;
      const path = name.slice(4);
      if (IMAGE_PATH.test(path)) setPath(data as Record<string, unknown>, path, firstUrl(value));
    }

    const badLinks = unsafeLinks(data);
    if (badLinks.length) {
      return fail("Links must be a site path like /lenses or a full https:// URL.", Object.fromEntries(badLinks.map((p) => [p, "Use /path or https://…"])));
    }

    const res = await saveContentBlock(actor, key, data, ip);
    if (!res.ok) return fromZod(res.error);
    updateTag(TAGS.content);
    refresh();
    return ok(undefined, "Section saved – the storefront is updated");
  });
}

export async function resetContentBlockAction(key: string): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    if (!isContentKey(key)) return fail("Unknown content section.");
    await resetContentBlock(actor, key, ip);
    updateTag(TAGS.content);
    refresh();
    return ok(undefined, "Section reset to the default content");
  });
}

/** datetime-local values are entered in store time (IST). */
function istDate(fd: FormData, key: string): Date | null | "invalid" {
  const v = str(fd, key);
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return "invalid";
  const d = new Date(`${v}:00+05:30`);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

function parseBanner(fd: FormData) {
  const startsAt = istDate(fd, "startsAt");
  const endsAt = istDate(fd, "endsAt");
  if (startsAt === "invalid" || endsAt === "invalid") {
    return { error: fail("Enter valid dates.", { ...(startsAt === "invalid" ? { startsAt: "Invalid date" } : {}), ...(endsAt === "invalid" ? { endsAt: "Invalid date" } : {}) }) };
  }
  const sortOrder = int(fd, "sortOrder");
  const parsed = bannerSchema.safeParse({
    title: str(fd, "title"),
    subtitle: optStr(fd, "subtitle"),
    imageUrl: firstUrl(fd.get("image")) || null,
    linkUrl: optStr(fd, "linkUrl"),
    linkLabel: optStr(fd, "linkLabel"),
    isActive: bool(fd, "isActive"),
    sortOrder: sortOrder === null ? 0 : sortOrder,
    startsAt,
    endsAt,
  });
  if (!parsed.success) return { error: fromZod(parsed.error) };
  if (parsed.data.linkUrl?.startsWith("//")) return { error: fail("Use a site path or https:// URL.", { linkUrl: "Use /path or https://…" }) };
  return { data: parsed.data };
}

export async function createBannerAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    const parsed = parseBanner(fd);
    if (parsed.error) return parsed.error;
    await createBanner(actor, parsed.data, ip);
    updateTag(TAGS.content);
    refresh();
    return ok(undefined, "Banner created");
  });
}

export async function updateBannerAction(id: string, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Banner not found.");
    const parsed = parseBanner(fd);
    if (parsed.error) return parsed.error;
    await updateBanner(actor, id, parsed.data, ip);
    updateTag(TAGS.content);
    refresh();
    return ok(undefined, "Banner updated");
  });
}

export async function setBannerActiveAction(id: string, active: boolean): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Banner not found.");
    await setBannerActive(actor, id, Boolean(active), ip);
    updateTag(TAGS.content);
    return ok(undefined, active ? "Banner is live" : "Banner hidden");
  });
}

export async function deleteBannerAction(id: string): Promise<ActionResult> {
  return runAdmin("content:write", async ({ actor, ip }) => {
    if (!idSchema.safeParse(id).success) return fail("Banner not found.");
    await deleteBanner(actor, id, ip);
    updateTag(TAGS.content);
    return ok(undefined, "Banner deleted");
  });
}
