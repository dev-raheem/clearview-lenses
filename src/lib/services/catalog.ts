import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";
import { startingPrice, type PricingRuleInput } from "@/lib/pricing/engine";
import { toPricingProduct } from "@/lib/pricing/product";
import type { LensOptionKind, LensType, StockStatus } from "@/generated/prisma/enums";
import { TAGS } from "./settings";

export const LENS_TYPE_LABELS: Record<LensType, string> = {
  SINGLE_VISION: "Single Vision",
  PROGRESSIVE: "Progressive",
  OFFICE_DIGITAL: "Office / Digital",
};

export const STOCK_LABELS: Record<StockStatus, string> = {
  IN_STOCK: "In stock",
  LOW_STOCK: "Low stock",
  OUT_OF_STOCK: "Out of stock",
  MADE_TO_ORDER: "Made to order",
};

export type CatalogOption = {
  lensOptionId: string;
  kind: LensOptionKind;
  code: string;
  name: string;
  description: string | null;
  indexValue: number | null;
  isActive: boolean;
  isDefault: boolean;
  priceDelta: number | null;
  defaultPriceDelta: number;
  sortOrder: number;
};

export type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  lensType: LensType;
  shortDescription: string | null;
  description: string | null;
  features: string[];
  regularPrice: number;
  salePrice: number | null;
  stockStatus: StockStatus;
  isFeatured: boolean;
  requiresPrescription: boolean;
  minSph: number;
  maxSph: number;
  maxCyl: number;
  seoTitle: string | null;
  seoDescription: string | null;
  sortOrder: number;
  createdAt: Date;
  brand: { id: string; name: string; slug: string };
  categories: { id: string; name: string; slug: string }[];
  images: { url: string; alt: string | null }[];
  options: CatalogOption[];
  fromPrice: number;
  rating: { average: number; count: number };
};

export { toPricingProduct };

const productInclude = {
  brand: { select: { id: true, name: true, slug: true, isActive: true } },
  categories: { select: { id: true, name: true, slug: true, isActive: true } },
  images: { orderBy: { sortOrder: "asc" as const }, select: { url: true, alt: true } },
  lensOptions: { include: { lensOption: true } },
};

type ProductRow = Awaited<ReturnType<typeof loadRows>>[number];

function loadRows(where: { isActive?: boolean; archivedAt?: null; slug?: string }) {
  return db.product.findMany({ where, include: productInclude, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] });
}

function mapRow(p: ProductRow, ratings: Map<string, { average: number; count: number }>): CatalogProduct {
  const options: CatalogOption[] = p.lensOptions
    .filter((lo) => lo.lensOption.isActive)
    .map((lo) => ({
      lensOptionId: lo.lensOptionId,
      kind: lo.lensOption.kind,
      code: lo.lensOption.code,
      name: lo.lensOption.name,
      description: lo.lensOption.description,
      indexValue: lo.lensOption.indexValue,
      isActive: lo.lensOption.isActive,
      isDefault: lo.isDefault,
      priceDelta: lo.priceDelta,
      defaultPriceDelta: lo.lensOption.defaultPriceDelta,
      sortOrder: lo.lensOption.sortOrder,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const base = {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    lensType: p.lensType,
    shortDescription: p.shortDescription,
    description: p.description,
    features: p.features,
    regularPrice: p.regularPrice,
    salePrice: p.salePrice,
    stockStatus: p.stockStatus,
    isFeatured: p.isFeatured,
    requiresPrescription: p.requiresPrescription,
    minSph: p.minSph,
    maxSph: p.maxSph,
    maxCyl: p.maxCyl,
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    sortOrder: p.sortOrder,
    createdAt: p.createdAt,
    brand: { id: p.brand.id, name: p.brand.name, slug: p.brand.slug },
    categories: p.categories.filter((c) => c.isActive).map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    images: p.images,
    options,
    rating: ratings.get(p.id) ?? { average: 0, count: 0 },
  };
  return { ...base, fromPrice: startingPrice(toPricingProduct(base)) };
}

async function ratingMap() {
  const rows = await db.review.groupBy({ by: ["productId"], where: { status: "APPROVED" }, _avg: { rating: true }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.productId, { average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count._all }]));
}

/** All purchasable products (active, not archived, brand active). Cached; invalidated by the "catalog" tag. */
export async function getActiveCatalog(): Promise<CatalogProduct[]> {
  "use cache";
  cacheTag(TAGS.catalog, TAGS.reviews);
  cacheLife("hours");
  const [rows, ratings] = await Promise.all([loadRows({ isActive: true, archivedAt: null }), ratingMap()]);
  return rows.filter((r) => r.brand.isActive).map((r) => mapRow(r, ratings));
}

export async function getProductBySlug(slug: string): Promise<CatalogProduct | null> {
  const catalog = await getActiveCatalog();
  return catalog.find((p) => p.slug === slug) ?? null;
}

export async function getProductById(id: string): Promise<CatalogProduct | null> {
  const catalog = await getActiveCatalog();
  return catalog.find((p) => p.id === id) ?? null;
}

export async function getBrands() {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  return db.brand.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
}

export async function getCategories() {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  return db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
}

export async function getLensOptions() {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  return db.lensOption.findMany({ where: { isActive: true }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] });
}

export async function getPricingRules(): Promise<PricingRuleInput[]> {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  const rules = await db.pricingRule.findMany({ where: { isActive: true } });
  return rules.map((r) => ({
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
}

export async function getApprovedReviews(productId: string) {
  "use cache";
  cacheTag(TAGS.reviews);
  cacheLife("hours");
  return db.review.findMany({
    where: { productId, status: "APPROVED" },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, authorName: true, rating: true, title: true, body: true, isVerifiedPurchase: true, createdAt: true },
  });
}

// ───────────── Search, filtering, sorting, pagination ─────────────

export const SORT_OPTIONS = {
  featured: "Featured",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  newest: "Newest",
  rating: "Top rated",
} as const;
export type SortKey = keyof typeof SORT_OPTIONS;

export type ProductFilters = {
  q?: string;
  brand?: string[];
  category?: string[];
  lensType?: LensType[];
  index?: string[];
  coating?: string[];
  minPrice?: number;
  maxPrice?: number;
  sort?: SortKey;
  page?: number;
  pageSize?: number;
};

function matchesQuery(p: CatalogProduct, q: string): boolean {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = [p.name, p.brand.name, p.shortDescription ?? "", p.description ?? "", LENS_TYPE_LABELS[p.lensType], ...p.categories.map((c) => c.name), ...p.options.map((o) => o.name), ...p.features]
    .join(" ")
    .toLowerCase();
  return terms.every((t) => haystack.includes(t));
}

export function filterProducts(catalog: CatalogProduct[], f: ProductFilters) {
  let items = catalog;
  if (f.q?.trim()) items = items.filter((p) => matchesQuery(p, f.q!.trim()));
  if (f.brand?.length) items = items.filter((p) => f.brand!.includes(p.brand.slug));
  if (f.category?.length) items = items.filter((p) => p.categories.some((c) => f.category!.includes(c.slug)));
  if (f.lensType?.length) items = items.filter((p) => f.lensType!.includes(p.lensType));
  if (f.index?.length) items = items.filter((p) => p.options.some((o) => o.kind === "INDEX" && f.index!.includes(o.code)));
  if (f.coating?.length) items = items.filter((p) => p.options.some((o) => o.kind === "COATING" && f.coating!.includes(o.code)));
  if (typeof f.minPrice === "number") items = items.filter((p) => p.fromPrice >= f.minPrice!);
  if (typeof f.maxPrice === "number") items = items.filter((p) => p.fromPrice <= f.maxPrice!);

  const sorted = [...items];
  switch (f.sort ?? "featured") {
    case "price-asc":
      sorted.sort((a, b) => a.fromPrice - b.fromPrice);
      break;
    case "price-desc":
      sorted.sort((a, b) => b.fromPrice - a.fromPrice);
      break;
    case "newest":
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case "rating":
      sorted.sort((a, b) => b.rating.average - a.rating.average || b.rating.count - a.rating.count);
      break;
    default:
      sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.sortOrder - b.sortOrder);
  }

  const pageSize = f.pageSize ?? 12;
  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, f.page ?? 1), pageCount);
  return { items: sorted.slice((page - 1) * pageSize, page * pageSize), total, page, pageCount, pageSize };
}

export function parseFilters(sp: Record<string, string | string[] | undefined>): ProductFilters {
  const list = (k: string) => {
    const v = sp[k];
    const arr = Array.isArray(v) ? v : v ? v.split(",") : [];
    return arr.map((s) => s.trim()).filter(Boolean).slice(0, 20);
  };
  const num = (k: string) => {
    const v = sp[k];
    const n = typeof v === "string" ? Number(v) : NaN;
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined; // rupees → paise
  };
  const sort = typeof sp.sort === "string" && sp.sort in SORT_OPTIONS ? (sp.sort as SortKey) : undefined;
  const page = typeof sp.page === "string" ? Math.max(1, parseInt(sp.page, 10) || 1) : 1;
  const lensTypes = list("type").filter((t): t is LensType => t in LENS_TYPE_LABELS);
  return {
    q: typeof sp.q === "string" ? sp.q.slice(0, 100) : undefined,
    brand: list("brand"),
    category: list("category"),
    lensType: lensTypes,
    index: list("index"),
    coating: list("coating"),
    minPrice: num("min"),
    maxPrice: num("max"),
    sort,
    page,
  };
}

/** Recent approved 4–5★ reviews with text, for the homepage. Only real, moderated reviews are shown. */
export async function getHomepageReviews(limit = 6) {
  "use cache";
  cacheTag(TAGS.reviews, TAGS.catalog);
  cacheLife("hours");
  return db.review.findMany({
    where: { status: "APPROVED", rating: { gte: 4 }, product: { isActive: true } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, authorName: true, rating: true, title: true, body: true, isVerifiedPurchase: true, createdAt: true, product: { select: { name: true, slug: true } } },
  });
}

export async function getBrandBySlug(slug: string) {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  return db.brand.findFirst({ where: { slug, isActive: true } });
}

export async function getCategoryBySlug(slug: string) {
  "use cache";
  cacheTag(TAGS.catalog);
  cacheLife("hours");
  return db.category.findFirst({ where: { slug, isActive: true } });
}
