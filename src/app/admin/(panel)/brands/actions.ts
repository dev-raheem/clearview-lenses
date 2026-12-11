"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { bool, int, optStr, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";
import { brandSchema, parseImageField } from "@/lib/validation/admin/catalog";

export async function saveBrand(brandId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const logo = parseImageField(str(fd, "logoUrl"));
    const image = parseImageField(str(fd, "imageUrl"));
    if (logo === null || image === null) return fail("An image could not be read. Please upload it again.");
    const parsed = brandSchema.safeParse({
      name: str(fd, "name"),
      slug: str(fd, "slug"),
      tagline: optStr(fd, "tagline"),
      description: optStr(fd, "description"),
      logoUrl: logo[0] ?? null,
      imageUrl: image[0] ?? null,
      isActive: bool(fd, "isActive"),
      sortOrder: int(fd, "sortOrder") ?? 0,
    });
    if (!parsed.success) return fromZod(parsed.error);
    const v = parsed.data;

    if (brandId && !(await db.brand.findUnique({ where: { id: brandId }, select: { id: true } }))) return fail("This brand no longer exists.");
    const clash = await db.brand.findFirst({ where: { slug: v.slug, ...(brandId ? { NOT: { id: brandId } } : {}) }, select: { id: true } });
    if (clash) return fail("Please correct the highlighted fields.", { slug: "Another brand already uses this slug" });

    const saved = brandId ? await db.brand.update({ where: { id: brandId }, data: v, select: { id: true } }) : await db.brand.create({ data: v, select: { id: true } });
    await audit({ actorId: actor.id, action: brandId ? "brand.update" : "brand.create", entityType: "Brand", entityId: saved.id, metadata: { name: v.name, slug: v.slug, isActive: v.isActive }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, brandId ? "Brand saved" : "Brand created");
  });
}

/** Deletes a brand only when no products (including archived ones) belong to it. */
export async function deleteBrand(brandId: string): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const brand = await db.brand.findUnique({ where: { id: brandId }, select: { name: true, slug: true, _count: { select: { products: true, pricingRules: true } } } });
    if (!brand) return fail("Brand not found.");
    if (brand._count.products > 0) return fail(`${brand.name} still has ${brand._count.products} product(s). Move or delete them first, or deactivate the brand instead.`);
    await db.$transaction(async (tx) => {
      await tx.brand.delete({ where: { id: brandId } });
      await audit({ actorId: actor.id, action: "brand.delete", entityType: "Brand", entityId: brandId, metadata: { name: brand.name, slug: brand.slug, pricingRulesRemoved: brand._count.pricingRules }, ipAddress: ip }, tx);
    });
    updateTag(TAGS.catalog);
    return ok(undefined, "Brand deleted");
  });
}
