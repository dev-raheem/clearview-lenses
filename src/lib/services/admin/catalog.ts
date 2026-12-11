import "server-only";
import { db } from "@/lib/db";
import { calculateUnitPrice, type PricingProduct, type PricingRuleInput } from "@/lib/pricing/engine";
import type { Prisma } from "@/generated/prisma/client";

export const PRODUCT_PAGE_SIZE = 20;

export const PRODUCT_SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  name: "Name A–Z",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
} as const;
export type ProductSort = keyof typeof PRODUCT_SORTS;

export type AdminProductFilters = {
  q?: string;
  brand?: string;
  category?: string;
  status?: string;
  featured?: string;
  sort?: string;
  page?: number;
};

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function parseAdminProductFilters(sp: Record<string, string | string[] | undefined>): AdminProductFilters {
  const page = Math.max(1, parseInt(first(sp.page) ?? "1", 10) || 1);
  return {
    q: first(sp.q)?.trim().slice(0, 100) || undefined,
    brand: first(sp.brand) || undefined,
    category: first(sp.category) || undefined,
    status: first(sp.status) || undefined,
    featured: first(sp.featured) || undefined,
    sort: first(sp.sort) || undefined,
    page,
  };
}

export async function listAdminProducts(f: AdminProductFilters) {
  const and: Prisma.ProductWhereInput[] = [];
  if (f.q) and.push({ OR: [{ name: { contains: f.q, mode: "insensitive" } }, { sku: { contains: f.q, mode: "insensitive" } }, { slug: { contains: f.q, mode: "insensitive" } }] });
  if (f.brand) and.push({ brandId: f.brand });
  if (f.category) and.push({ categories: { some: { id: f.category } } });
  if (f.status === "active") and.push({ isActive: true, archivedAt: null });
  else if (f.status === "hidden") and.push({ isActive: false, archivedAt: null });
  else if (f.status === "archived") and.push({ archivedAt: { not: null } });
  else and.push({ archivedAt: null });
  if (f.featured === "yes") and.push({ isFeatured: true });
  else if (f.featured === "no") and.push({ isFeatured: false });

  const where: Prisma.ProductWhereInput = { AND: and };
  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    f.sort === "oldest"
      ? [{ createdAt: "asc" }]
      : f.sort === "name"
        ? [{ name: "asc" }]
        : f.sort === "price-asc"
          ? [{ regularPrice: "asc" }]
          : f.sort === "price-desc"
            ? [{ regularPrice: "desc" }]
            : [{ createdAt: "desc" }];

  const total = await db.product.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE));
  const page = Math.min(f.page ?? 1, pageCount);
  const items = await db.product.findMany({
    where,
    orderBy,
    skip: (page - 1) * PRODUCT_PAGE_SIZE,
    take: PRODUCT_PAGE_SIZE,
    select: {
      id: true,
      name: true,
      sku: true,
      slug: true,
      lensType: true,
      regularPrice: true,
      salePrice: true,
      stockStatus: true,
      stockQuantity: true,
      isActive: true,
      isFeatured: true,
      archivedAt: true,
      brand: { select: { name: true } },
      categories: { select: { name: true }, orderBy: { sortOrder: "asc" } },
      images: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 },
      _count: { select: { orderItems: true } },
    },
  });
  return { items, total, page, pageCount };
}

export async function getProductFormOptions() {
  const [brands, categories, lensOptions] = await Promise.all([
    db.brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, isActive: true } }),
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, isActive: true } }),
    db.lensOption.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }], select: { id: true, kind: true, code: true, name: true, defaultPriceDelta: true, isActive: true } }),
  ]);
  return { brands, categories, lensOptions };
}

export async function getProductForEdit(id: string) {
  return db.product.findUnique({
    where: { id },
    include: {
      categories: { select: { id: true } },
      images: { orderBy: { sortOrder: "asc" }, select: { url: true } },
      lensOptions: { select: { lensOptionId: true, priceDelta: true, isDefault: true } },
      _count: { select: { orderItems: true, reviews: true } },
    },
  });
}

/** Light product list for the price preview calculator. */
export async function getPreviewProducts() {
  const products = await db.product.findMany({
    where: { archivedAt: null },
    orderBy: [{ brand: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    select: {
      id: true,
      name: true,
      isActive: true,
      brand: { select: { name: true } },
      lensOptions: { select: { lensOptionId: true, isDefault: true, lensOption: { select: { kind: true, name: true, isActive: true, sortOrder: true } } } },
    },
  });
  return products.map((p) => ({
    id: p.id,
    name: `${p.name}${p.isActive ? "" : " (hidden)"}`,
    brand: p.brand.name,
    options: p.lensOptions
      .filter((o) => o.lensOption.isActive)
      .sort((a, b) => a.lensOption.sortOrder - b.lensOption.sortOrder)
      .map((o) => ({ id: o.lensOptionId, kind: o.lensOption.kind, name: o.lensOption.name, isDefault: o.isDefault })),
  }));
}

/** Runs the real pricing engine against fresh (uncached) database data. */
export async function previewPrice(input: { productId: string; indexOptionId: string | null; coatingOptionId: string | null; sph: number | null; cyl: number | null }) {
  const product = await db.product.findUnique({
    where: { id: input.productId },
    include: { lensOptions: { include: { lensOption: true } } },
  });
  if (!product) return null;
  const pricingProduct: PricingProduct = {
    id: product.id,
    brandId: product.brandId,
    lensType: product.lensType,
    regularPrice: product.regularPrice,
    salePrice: product.salePrice,
    minSph: product.minSph,
    maxSph: product.maxSph,
    maxCyl: product.maxCyl,
    options: product.lensOptions.map((lo) => ({
      lensOptionId: lo.lensOptionId,
      kind: lo.lensOption.kind,
      code: lo.lensOption.code,
      name: lo.lensOption.name,
      isActive: lo.lensOption.isActive,
      isDefault: lo.isDefault,
      priceDelta: lo.priceDelta,
      defaultPriceDelta: lo.lensOption.defaultPriceDelta,
    })),
  };
  const rules: PricingRuleInput[] = (await db.pricingRule.findMany({ where: { isActive: true } })).map((r) => ({
    id: r.id,
    name: r.name,
    isActive: r.isActive,
    priority: r.priority,
    brandId: r.brandId,
    lensType: r.lensType,
    lensOptionId: r.lensOptionId,
    minAbsSph: r.minAbsSph,
    minAbsCyl: r.minAbsCyl,
    adjustmentType: r.adjustmentType,
    adjustmentValue: r.adjustmentValue,
    requiresQuote: r.requiresQuote,
  }));
  const rx = input.sph !== null || input.cyl !== null ? { rightSph: input.sph, leftSph: input.sph, rightCyl: input.cyl, leftCyl: input.cyl } : null;
  const result = calculateUnitPrice(pricingProduct, { indexOptionId: input.indexOptionId, coatingOptionId: input.coatingOptionId }, rules, rx);
  return {
    unitPrice: result.unitPrice,
    compareAtPrice: result.compareAtPrice,
    lines: result.lines,
    index: result.index?.name ?? null,
    coating: result.coating?.name ?? null,
    requiresQuote: result.requiresQuote,
    quoteReasons: result.quoteReasons,
  };
}

export type PricePreview = NonNullable<Awaited<ReturnType<typeof previewPrice>>>;
