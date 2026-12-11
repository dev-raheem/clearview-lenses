"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { bool, int, optStr, rupees, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";
import { decimal, parseImageField, productSchema } from "@/lib/validation/admin/catalog";

function isUniqueViolation(error: unknown): error is { code: string; meta?: { target?: unknown } } {
  return !!error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === "P2002";
}

export async function saveProduct(productId: string | null, _prev: ActionResult<{ id: string }> | null, fd: FormData): Promise<ActionResult<{ id: string }>> {
  return runAdmin("products:write", async ({ actor, ip }) => {
    const images = parseImageField(str(fd, "images"));
    if (images === null) return fail("The image list could not be read. Please re-upload the images.");

    // Lens options matrix: opt_<id>_on, opt_<id>_price (₹ override, blank = option default), default_<KIND>.
    const allOptions = await db.lensOption.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }], select: { id: true, kind: true } });
    const optionErrors: Record<string, string> = {};
    const offered = allOptions
      .filter((o) => bool(fd, `opt_${o.id}_on`))
      .map((o) => {
        const priceDelta = rupees(fd, `opt_${o.id}_price`);
        if (priceDelta !== null && Number.isNaN(priceDelta)) optionErrors[`opt_${o.id}_price`] = "Enter a valid amount";
        return { lensOptionId: o.id, kind: o.kind, priceDelta, isDefault: str(fd, `default_${o.kind}`) === o.id };
      });
    for (const kind of ["INDEX", "COATING"] as const) {
      const ofKind = offered.filter((o) => o.kind === kind);
      if (ofKind.length > 0 && !ofKind.some((o) => o.isDefault)) ofKind[0]!.isDefault = true;
    }
    if (Object.keys(optionErrors).length) return fail("Please correct the lens option prices.", optionErrors);

    const parsed = productSchema.safeParse({
      name: str(fd, "name"),
      slug: str(fd, "slug"),
      sku: str(fd, "sku"),
      brandId: str(fd, "brandId"),
      categoryIds: Array.from(new Set(fd.getAll("categoryIds").filter((v): v is string => typeof v === "string" && v !== ""))),
      lensType: str(fd, "lensType"),
      shortDescription: optStr(fd, "shortDescription"),
      description: optStr(fd, "description"),
      features: str(fd, "features")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      regularPrice: rupees(fd, "regularPrice") ?? NaN,
      salePrice: rupees(fd, "salePrice"),
      stockStatus: str(fd, "stockStatus"),
      stockQuantity: int(fd, "stockQuantity"),
      isActive: bool(fd, "isActive"),
      isFeatured: bool(fd, "isFeatured"),
      requiresPrescription: bool(fd, "requiresPrescription"),
      minSph: decimal(str(fd, "minSph")) ?? NaN,
      maxSph: decimal(str(fd, "maxSph")) ?? NaN,
      maxCyl: decimal(str(fd, "maxCyl")) ?? NaN,
      seoTitle: optStr(fd, "seoTitle"),
      seoDescription: optStr(fd, "seoDescription"),
      images,
      lensOptions: offered.map(({ lensOptionId, priceDelta, isDefault }) => ({ lensOptionId, priceDelta, isDefault })),
    });
    if (!parsed.success) return fromZod(parsed.error);
    const v = parsed.data;

    const existing = productId ? await db.product.findUnique({ where: { id: productId }, select: { id: true, archivedAt: true } }) : null;
    if (productId && !existing) return fail("This product no longer exists.");
    const isActive = existing?.archivedAt ? false : v.isActive;

    const errors: Record<string, string> = {};
    const [brand, categoryCount, slugClash, skuClash] = await Promise.all([
      db.brand.findUnique({ where: { id: v.brandId }, select: { id: true } }),
      v.categoryIds.length ? db.category.count({ where: { id: { in: v.categoryIds } } }) : Promise.resolve(0),
      db.product.findFirst({ where: { slug: v.slug, ...(productId ? { NOT: { id: productId } } : {}) }, select: { id: true } }),
      db.product.findFirst({ where: { sku: v.sku, ...(productId ? { NOT: { id: productId } } : {}) }, select: { id: true } }),
    ]);
    if (!brand) errors.brandId = "Select a valid brand";
    if (categoryCount !== v.categoryIds.length) errors.categoryIds = "One of the selected categories no longer exists";
    if (slugClash) errors.slug = "Another product already uses this slug";
    if (skuClash) errors.sku = "Another product already uses this SKU";
    if (isActive && !offered.some((o) => o.kind === "INDEX")) errors.lensOptions = "Offer at least one lens index before making the product visible";
    if (Object.keys(errors).length) return fail("Please correct the highlighted fields.", errors);

    const data = {
      name: v.name,
      slug: v.slug,
      sku: v.sku,
      brandId: v.brandId,
      lensType: v.lensType,
      shortDescription: v.shortDescription,
      description: v.description,
      features: v.features,
      regularPrice: v.regularPrice,
      salePrice: v.salePrice,
      stockStatus: v.stockStatus,
      stockQuantity: v.stockQuantity,
      isActive,
      isFeatured: v.isFeatured,
      requiresPrescription: v.requiresPrescription,
      minSph: v.minSph,
      maxSph: v.maxSph,
      maxCyl: v.maxCyl,
      seoTitle: v.seoTitle,
      seoDescription: v.seoDescription,
    };

    let id: string;
    try {
      id = await db.$transaction(async (tx) => {
        let savedId: string;
        if (productId) {
          await tx.product.update({ where: { id: productId }, data: { ...data, categories: { set: v.categoryIds.map((c) => ({ id: c })) } } });
          await tx.productImage.deleteMany({ where: { productId } });
          await tx.productLensOption.deleteMany({ where: { productId } });
          savedId = productId;
        } else {
          const created = await tx.product.create({ data: { ...data, categories: { connect: v.categoryIds.map((c) => ({ id: c })) } }, select: { id: true } });
          savedId = created.id;
        }
        if (v.images.length) {
          await tx.productImage.createMany({ data: v.images.map((url, i) => ({ productId: savedId, url, alt: i === 0 ? v.name : `${v.name} — view ${i + 1}`, sortOrder: i })) });
        }
        if (v.lensOptions.length) {
          await tx.productLensOption.createMany({ data: v.lensOptions.map((o) => ({ productId: savedId, lensOptionId: o.lensOptionId, priceDelta: o.priceDelta, isDefault: o.isDefault })) });
        }
        await audit(
          {
            actorId: actor.id,
            action: productId ? "product.update" : "product.create",
            entityType: "Product",
            entityId: savedId,
            metadata: { name: v.name, sku: v.sku, regularPrice: v.regularPrice, salePrice: v.salePrice, isActive, lensOptions: v.lensOptions.length },
            ipAddress: ip,
          },
          tx,
        );
        return savedId;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const target = JSON.stringify(error.meta?.target ?? "");
        return fail("Please correct the highlighted fields.", target.includes("sku") ? { sku: "Another product already uses this SKU" } : { slug: "Another product already uses this slug" });
      }
      throw error;
    }

    updateTag(TAGS.catalog);
    return ok({ id }, productId ? "Product saved" : "Product created");
  });
}

export async function setProductVisibility(id: string, visible: boolean): Promise<ActionResult> {
  return runAdmin("products:write", async ({ actor, ip }) => {
    const product = await db.product.findUnique({ where: { id }, select: { archivedAt: true, name: true, lensOptions: { select: { lensOption: { select: { kind: true } } } } } });
    if (!product) return fail("Product not found.");
    if (visible && product.archivedAt) return fail("Restore this archived product before publishing it.");
    if (visible && !product.lensOptions.some((o) => o.lensOption.kind === "INDEX")) return fail("Offer at least one lens index before publishing this product.");
    await db.product.update({ where: { id }, data: { isActive: visible } });
    await audit({ actorId: actor.id, action: visible ? "product.publish" : "product.unpublish", entityType: "Product", entityId: id, metadata: { name: product.name }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, visible ? "Product is now visible in the store" : "Product hidden from the store");
  });
}

export async function setProductFeatured(id: string, featured: boolean): Promise<ActionResult> {
  return runAdmin("products:write", async ({ actor, ip }) => {
    const product = await db.product.findUnique({ where: { id }, select: { name: true, archivedAt: true } });
    if (!product) return fail("Product not found.");
    if (featured && product.archivedAt) return fail("Archived products cannot be featured.");
    await db.product.update({ where: { id }, data: { isFeatured: featured } });
    await audit({ actorId: actor.id, action: featured ? "product.feature" : "product.unfeature", entityType: "Product", entityId: id, metadata: { name: product.name }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, featured ? "Product featured" : "Product no longer featured");
  });
}

/** Hard-deletes a product that has never been ordered; otherwise archives it so order history stays intact. */
export async function deleteProduct(id: string): Promise<ActionResult<{ archived: boolean }>> {
  return runAdmin<{ archived: boolean }>("products:write", async ({ actor, ip }) => {
    const product = await db.product.findUnique({ where: { id }, select: { name: true, sku: true, archivedAt: true, _count: { select: { orderItems: true } } } });
    if (!product) return fail("Product not found.");
    if (product._count.orderItems > 0) {
      if (product.archivedAt) return fail("This product is already archived. Products with orders cannot be deleted.");
      await db.product.update({ where: { id }, data: { archivedAt: new Date(), isActive: false, isFeatured: false } });
      await audit({ actorId: actor.id, action: "product.archive", entityType: "Product", entityId: id, metadata: { name: product.name, sku: product.sku, orderItems: product._count.orderItems }, ipAddress: ip });
      updateTag(TAGS.catalog);
      return ok({ archived: true }, "Product has orders, so it was archived instead of deleted");
    }
    await db.$transaction(async (tx) => {
      await tx.product.delete({ where: { id } });
      await audit({ actorId: actor.id, action: "product.delete", entityType: "Product", entityId: id, metadata: { name: product.name, sku: product.sku }, ipAddress: ip }, tx);
    });
    updateTag(TAGS.catalog);
    return ok({ archived: false }, "Product deleted");
  });
}

export async function restoreProduct(id: string): Promise<ActionResult> {
  return runAdmin("products:write", async ({ actor, ip }) => {
    const product = await db.product.findUnique({ where: { id }, select: { name: true, archivedAt: true } });
    if (!product) return fail("Product not found.");
    if (!product.archivedAt) return fail("This product is not archived.");
    await db.product.update({ where: { id }, data: { archivedAt: null, isActive: false } });
    await audit({ actorId: actor.id, action: "product.restore", entityType: "Product", entityId: id, metadata: { name: product.name }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, "Product restored as hidden — publish it when ready");
  });
}
