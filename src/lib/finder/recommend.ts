/**
 * Lens finder recommendation – a pure function over catalogue data. It only suggests a lens
 * configuration from the customer's answers; it never interprets prescriptions. Final suitability
 * is always confirmed by an optician when the prescription is verified.
 */
import { z } from "zod";
import { calculateUnitPrice, type PricingRuleInput } from "@/lib/pricing/engine";
import { toPricingProduct } from "@/lib/pricing/product";
import type { CatalogProduct } from "@/lib/services/catalog";

export const FINDER_USAGE = {
  screens: "Computer & phone screens",
  outdoor: "Outdoors & driving",
  reading: "Reading & close work",
  general: "All-day everyday wear",
} as const;

export const FINDER_POWER = {
  low: "Up to ±2.00",
  medium: "±2.25 to ±4.00",
  high: "±4.25 to ±6.00",
  very_high: "Above ±6.00",
  unknown: "I don't know",
} as const;

export const FINDER_BUDGET = {
  value: "Best value",
  balanced: "Balanced",
  premium: "Premium",
} as const;

export const finderAnswersSchema = z.object({
  lensType: z.enum(["SINGLE_VISION", "PROGRESSIVE", "OFFICE_DIGITAL"]),
  usage: z.array(z.enum(Object.keys(FINDER_USAGE) as [keyof typeof FINDER_USAGE, ...(keyof typeof FINDER_USAGE)[]])).max(4).default([]),
  power: z.enum(Object.keys(FINDER_POWER) as [keyof typeof FINDER_POWER, ...(keyof typeof FINDER_POWER)[]]),
  brand: z.string().max(60).default("any"),
  budget: z.enum(["value", "balanced", "premium"]),
});

export type FinderAnswers = z.infer<typeof finderAnswersSchema>;

export type Recommendation = {
  productId: string;
  slug: string;
  name: string;
  brandName: string;
  imageUrl: string | null;
  indexOptionId: string | null;
  indexName: string | null;
  indexCode: string | null;
  coatingOptionId: string | null;
  coatingName: string | null;
  coatingCode: string | null;
  unitPrice: number;
  compareAtPrice: number | null;
  reasons: string[];
};

const INDEX_ORDER = ["1.50", "1.56", "1.59", "1.60", "1.67", "1.74"];

function preferredIndex(power: FinderAnswers["power"], budget: FinderAnswers["budget"]): string {
  switch (power) {
    case "low":
      return budget === "premium" ? "1.60" : "1.50";
    case "medium":
      return "1.60";
    case "high":
      return "1.67";
    case "very_high":
      return "1.74";
    default:
      return budget === "premium" ? "1.60" : "1.50";
  }
}

function preferredCoating(a: FinderAnswers): string {
  if (a.usage.includes("outdoor")) return "PHOTO";
  if (a.usage.includes("screens") || a.lensType === "OFFICE_DIGITAL") return "BLUE";
  if (a.budget === "premium") return "PREMIUM_AR";
  return "BASIC_AR";
}

function pickIndex(product: CatalogProduct, wanted: string) {
  const options = product.options.filter((o) => o.kind === "INDEX" && o.isActive);
  if (options.length === 0) return null;
  const exact = options.find((o) => o.code === wanted);
  if (exact) return exact;
  const rank = (code: string) => {
    const i = INDEX_ORDER.indexOf(code);
    return i === -1 ? Number(code) || 0 : i;
  };
  const target = rank(wanted);
  const higher = options.filter((o) => rank(o.code) >= target).sort((x, y) => rank(x.code) - rank(y.code));
  return higher[0] ?? [...options].sort((x, y) => rank(y.code) - rank(x.code))[0]!;
}

function pickCoating(product: CatalogProduct, wanted: string) {
  const options = product.options.filter((o) => o.kind === "COATING" && o.isActive);
  if (options.length === 0) return null;
  return options.find((o) => o.code === wanted) ?? options.find((o) => o.isDefault) ?? options[0]!;
}

export function recommendLenses(catalog: CatalogProduct[], rules: PricingRuleInput[], answers: FinderAnswers, limit = 3): Recommendation[] {
  const available = catalog.filter((p) => p.stockStatus !== "OUT_OF_STOCK" && p.lensType === answers.lensType);
  const wantsBrand = answers.brand !== "any" ? answers.brand : null;
  const brandMatches = wantsBrand ? available.filter((p) => p.brand.slug === wantsBrand) : [];
  const pool = brandMatches.length > 0 ? brandMatches : available;
  if (pool.length === 0) return [];

  const wantedIndex = preferredIndex(answers.power, answers.budget);
  const wantedCoating = preferredCoating(answers);

  const priced = pool.map((product) => {
    const index = pickIndex(product, wantedIndex);
    const coating = pickCoating(product, wantedCoating);
    const price = calculateUnitPrice(toPricingProduct(product), { indexOptionId: index?.lensOptionId ?? null, coatingOptionId: coating?.lensOptionId ?? null }, rules);
    const reasons: string[] = [];
    let score = 0;

    if (wantsBrand && product.brand.slug === wantsBrand) {
      score += 4;
      reasons.push(`${product.brand.name} – your preferred brand`);
    }
    if (coating?.code === wantedCoating) {
      score += 3;
      if (wantedCoating === "PHOTO") reasons.push("Photochromic – darkens outdoors, clear indoors");
      else if (wantedCoating === "BLUE") reasons.push("Blue protection for screen-heavy days");
      else if (wantedCoating === "PREMIUM_AR") reasons.push("Premium anti-reflective coating");
      else reasons.push("Anti-reflective coating included");
    }
    if (index?.code === wantedIndex) {
      score += 2;
      if (answers.power !== "unknown" && answers.power !== "low") reasons.push(`${index.name} – thinner and lighter for your power range`);
    } else if (index && answers.power !== "unknown") {
      reasons.push(`${index.name} – the closest thickness available for this lens`);
    }
    const cats = product.categories.map((c) => c.slug);
    if (answers.usage.includes("screens") && cats.includes("blue-protection")) score += 1;
    if (answers.usage.includes("outdoor") && cats.includes("photochromic")) score += 1;
    if (product.isFeatured) score += 0.5;
    if (product.rating.count > 0) score += product.rating.average / 10;

    return { product, index, coating, price, score, reasons };
  });

  const prices = priced.map((p) => p.price.unitPrice).sort((a, b) => a - b);
  const median = prices[Math.floor(prices.length / 2)] ?? 0;
  const budgetScore = (unit: number) => {
    if (answers.budget === "value") return -unit / 100_000;
    if (answers.budget === "premium") return unit / 100_000;
    return -Math.abs(unit - median) / 100_000;
  };

  return priced
    .sort((a, b) => b.score + budgetScore(b.price.unitPrice) - (a.score + budgetScore(a.price.unitPrice)))
    .slice(0, limit)
    .map(({ product, index, coating, price, reasons }) => ({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      brandName: product.brand.name,
      imageUrl: product.images[0]?.url ?? null,
      indexOptionId: index?.lensOptionId ?? null,
      indexName: index?.name ?? null,
      indexCode: index?.code ?? null,
      coatingOptionId: coating?.lensOptionId ?? null,
      coatingName: coating?.name ?? null,
      coatingCode: coating?.code ?? null,
      unitPrice: price.unitPrice,
      compareAtPrice: price.compareAtPrice,
      reasons: reasons.length ? reasons : ["A great match for your lens type"],
    }));
}
