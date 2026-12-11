import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { UserFacingError } from "@/lib/actions/result";
import { CONTENT_DEFAULTS, contentSchemas, type ContentData, type ContentKey } from "@/lib/services/content";
import type { CurrentUser } from "@/lib/auth/session";
import type { BannerInput, PageInput } from "@/lib/validation/admin/content";
import { Prisma } from "@/generated/prisma/client";

export const CONTENT_KEYS = Object.keys(contentSchemas) as ContentKey[];

export function isContentKey(value: string): value is ContentKey {
  return (CONTENT_KEYS as string[]).includes(value);
}

/** Uncached read for the editor: the stored block when valid, otherwise the defaults. */
export async function loadContentBlocks(): Promise<{ [K in ContentKey]: { data: ContentData<K>; customized: boolean; updatedAt: Date | null } }> {
  const rows = await db.contentBlock.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const out = {} as { [K in ContentKey]: { data: ContentData<K>; customized: boolean; updatedAt: Date | null } };
  for (const key of CONTENT_KEYS) {
    const row = byKey.get(key);
    const parsed = row ? contentSchemas[key].safeParse(row.data) : null;
    (out as Record<string, unknown>)[key] = {
      data: parsed?.success ? parsed.data : CONTENT_DEFAULTS[key],
      customized: Boolean(parsed?.success),
      updatedAt: row?.updatedAt ?? null,
    };
  }
  return out;
}

export async function saveContentBlock(actor: CurrentUser, key: ContentKey, data: unknown, ip: string | null) {
  const parsed = contentSchemas[key].safeParse(data);
  if (!parsed.success) return { ok: false as const, error: parsed.error };
  await db.contentBlock.upsert({
    where: { key },
    update: { data: parsed.data as Prisma.InputJsonValue },
    create: { key, data: parsed.data as Prisma.InputJsonValue },
  });
  await audit({ actorId: actor.id, action: "content.block_saved", entityType: "content_block", entityId: key, ipAddress: ip });
  return { ok: true as const };
}

export async function resetContentBlock(actor: CurrentUser, key: ContentKey, ip: string | null) {
  await db.contentBlock.deleteMany({ where: { key } });
  await audit({ actorId: actor.id, action: "content.block_reset", entityType: "content_block", entityId: key, ipAddress: ip });
}

// ───────────── Banners ─────────────

export async function listBanners() {
  return db.banner.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] });
}

function bannerData(input: BannerInput) {
  return {
    title: input.title,
    subtitle: input.subtitle || null,
    imageUrl: input.imageUrl || null,
    linkUrl: input.linkUrl || null,
    linkLabel: input.linkLabel || null,
    isActive: input.isActive,
    sortOrder: input.sortOrder,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
  };
}

export async function createBanner(actor: CurrentUser, input: BannerInput, ip: string | null) {
  const banner = await db.banner.create({ data: bannerData(input) });
  await audit({ actorId: actor.id, action: "content.banner_created", entityType: "banner", entityId: banner.id, metadata: { title: banner.title }, ipAddress: ip });
  return banner;
}

export async function updateBanner(actor: CurrentUser, id: string, input: BannerInput, ip: string | null) {
  const exists = await db.banner.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new UserFacingError("Banner not found.");
  await db.banner.update({ where: { id }, data: bannerData(input) });
  await audit({ actorId: actor.id, action: "content.banner_updated", entityType: "banner", entityId: id, ipAddress: ip });
}

export async function setBannerActive(actor: CurrentUser, id: string, isActive: boolean, ip: string | null) {
  const res = await db.banner.updateMany({ where: { id }, data: { isActive } });
  if (res.count === 0) throw new UserFacingError("Banner not found.");
  await audit({ actorId: actor.id, action: isActive ? "content.banner_activated" : "content.banner_deactivated", entityType: "banner", entityId: id, ipAddress: ip });
}

export async function deleteBanner(actor: CurrentUser, id: string, ip: string | null) {
  const res = await db.banner.deleteMany({ where: { id } });
  if (res.count === 0) throw new UserFacingError("Banner not found.");
  await audit({ actorId: actor.id, action: "content.banner_deleted", entityType: "banner", entityId: id, ipAddress: ip });
}

// ───────────── CMS pages ─────────────

export async function listPages() {
  return db.page.findMany({ orderBy: [{ slug: "asc" }], select: { id: true, slug: true, title: true, isPublished: true, updatedAt: true } });
}

export async function getPage(id: string) {
  return db.page.findUnique({ where: { id } });
}

function pageData(input: PageInput) {
  return {
    slug: input.slug,
    title: input.title,
    body: input.body,
    seoTitle: input.seoTitle || null,
    seoDescription: input.seoDescription || null,
    isPublished: input.isPublished,
  };
}

function isSlugConflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function createPage(actor: CurrentUser, input: PageInput, ip: string | null) {
  try {
    const page = await db.page.create({ data: pageData(input) });
    await audit({ actorId: actor.id, action: "content.page_created", entityType: "page", entityId: page.id, metadata: { slug: page.slug }, ipAddress: ip });
    return { ok: true as const, id: page.id };
  } catch (error) {
    if (isSlugConflict(error)) return { ok: false as const, slugTaken: true };
    throw error;
  }
}

export async function updatePage(actor: CurrentUser, id: string, input: PageInput, ip: string | null) {
  const existing = await db.page.findUnique({ where: { id }, select: { slug: true } });
  if (!existing) throw new UserFacingError("Page not found.");
  try {
    await db.page.update({ where: { id }, data: pageData(input) });
  } catch (error) {
    if (isSlugConflict(error)) return { ok: false as const, slugTaken: true };
    throw error;
  }
  await audit({ actorId: actor.id, action: "content.page_updated", entityType: "page", entityId: id, metadata: { slug: input.slug, previousSlug: existing.slug !== input.slug ? existing.slug : undefined }, ipAddress: ip });
  return { ok: true as const };
}

export async function deletePage(actor: CurrentUser, id: string, ip: string | null) {
  const page = await db.page.findUnique({ where: { id }, select: { slug: true } });
  if (!page) throw new UserFacingError("Page not found.");
  await db.page.delete({ where: { id } });
  await audit({ actorId: actor.id, action: "content.page_deleted", entityType: "page", entityId: id, metadata: { slug: page.slug }, ipAddress: ip });
}

export async function listFeaturedProducts() {
  return db.product.findMany({
    where: { isFeatured: true, archivedAt: null },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, isActive: true, brand: { select: { name: true } }, images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } } },
  });
}
