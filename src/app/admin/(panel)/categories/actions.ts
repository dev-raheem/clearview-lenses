"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { bool, int, optStr, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";
import { categorySchema, parseImageField } from "@/lib/validation/admin/catalog";

export async function saveCategory(categoryId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const images = parseImageField(str(fd, "imageUrl"));
    if (images === null) return fail("The image could not be read. Please upload it again.");
    const parsed = categorySchema.safeParse({
      name: str(fd, "name"),
      slug: str(fd, "slug"),
      description: optStr(fd, "description"),
      imageUrl: images[0] ?? null,
      isActive: bool(fd, "isActive"),
      sortOrder: int(fd, "sortOrder") ?? 0,
      seoTitle: optStr(fd, "seoTitle"),
      seoDescription: optStr(fd, "seoDescription"),
    });
    if (!parsed.success) return fromZod(parsed.error);
    const v = parsed.data;

    if (categoryId && !(await db.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) return fail("This category no longer exists.");
    const clash = await db.category.findFirst({ where: { slug: v.slug, ...(categoryId ? { NOT: { id: categoryId } } : {}) }, select: { id: true } });
    if (clash) return fail("Please correct the highlighted fields.", { slug: "Another category already uses this slug" });

    const saved = categoryId ? await db.category.update({ where: { id: categoryId }, data: v, select: { id: true } }) : await db.category.create({ data: v, select: { id: true } });
    await audit({ actorId: actor.id, action: categoryId ? "category.update" : "category.create", entityType: "Category", entityId: saved.id, metadata: { name: v.name, slug: v.slug, isActive: v.isActive }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, categoryId ? "Category saved" : "Category created");
  });
}

/** Deletes a category. Products are only disconnected from it, never deleted. */
export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const category = await db.category.findUnique({ where: { id: categoryId }, select: { name: true, slug: true, _count: { select: { products: true } } } });
    if (!category) return fail("Category not found.");
    await db.$transaction(async (tx) => {
      await tx.category.update({ where: { id: categoryId }, data: { products: { set: [] } } });
      await tx.category.delete({ where: { id: categoryId } });
      await audit({ actorId: actor.id, action: "category.delete", entityType: "Category", entityId: categoryId, metadata: { name: category.name, slug: category.slug, productsDisconnected: category._count.products }, ipAddress: ip }, tx);
    });
    updateTag(TAGS.catalog);
    return ok(undefined, category._count.products ? `Category deleted and removed from ${category._count.products} product(s)` : "Category deleted");
  });
}
