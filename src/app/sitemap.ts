import type { MetadataRoute } from "next";
import { getActiveCatalog, getBrands, getCategories } from "@/lib/services/catalog";
import { getPublishedPageSlugs } from "@/lib/services/content";
import { absoluteUrl } from "@/lib/utils";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, brands, categories, pages] = await Promise.all([getActiveCatalog(), getBrands(), getCategories(), getPublishedPageSlugs()]);
  const fixed = ["/", "/lenses", "/lens-finder", "/how-it-works", "/help", "/upload-prescription", "/track-order"].map((path) => ({
    url: absoluteUrl(path),
    changeFrequency: "weekly" as const,
    priority: path === "/" ? 1 : 0.7,
  }));
  return [
    ...fixed,
    ...products.map((p) => ({ url: absoluteUrl(`/lenses/${p.slug}`), changeFrequency: "weekly" as const, priority: 0.8 })),
    ...brands.map((b) => ({ url: absoluteUrl(`/brands/${b.slug}`), lastModified: b.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...categories.map((c) => ({ url: absoluteUrl(`/categories/${c.slug}`), lastModified: c.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...pages.map((p) => ({ url: absoluteUrl(p.slug === "about" ? "/about" : `/legal/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "monthly" as const, priority: 0.4 })),
  ];
}
