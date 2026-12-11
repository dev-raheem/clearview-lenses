import { describe, expect, it } from "vitest";
import { recommendLenses } from "@/lib/finder/recommend";
import type { CatalogProduct } from "@/lib/services/catalog";
import { rupees } from "../support/fixtures";

type Opt = CatalogProduct["options"][number];
const opt = (kind: "INDEX" | "COATING", code: string, delta: number, i: number): Opt => ({
  lensOptionId: `${kind}-${code}`,
  kind,
  code,
  name: code,
  description: null,
  indexValue: null,
  isActive: true,
  isDefault: i === 0,
  priceDelta: null,
  defaultPriceDelta: rupees(delta),
  sortOrder: i,
});

function product(id: string, brand: string, lensType: CatalogProduct["lensType"], price: number, coatings = ["BASIC_AR", "BLUE", "PHOTO"]): CatalogProduct {
  return {
    id,
    name: `${brand} ${lensType}`,
    slug: id,
    sku: id,
    lensType,
    shortDescription: null,
    description: null,
    features: [],
    regularPrice: rupees(price),
    salePrice: null,
    stockStatus: "MADE_TO_ORDER",
    isFeatured: false,
    requiresPrescription: true,
    minSph: -10,
    maxSph: 8,
    maxCyl: 4,
    seoTitle: null,
    seoDescription: null,
    sortOrder: 0,
    createdAt: new Date(),
    brand: { id: `b-${brand}`, name: brand, slug: brand },
    categories: [],
    images: [],
    options: [opt("INDEX", "1.50", 0, 0), opt("INDEX", "1.60", 800, 1), opt("INDEX", "1.67", 1800, 2), ...coatings.map((c, i) => opt("COATING", c, [0, 600, 2500][i] ?? 0, i))],
    fromPrice: rupees(price),
    rating: { average: 0, count: 0 },
  };
}

const catalog = [
  product("cv-sv", "clearview", "SINGLE_VISION", 1499),
  product("zs-sv", "zeiss", "SINGLE_VISION", 6490),
  product("cv-pg", "clearview", "PROGRESSIVE", 4999),
  { ...product("oos", "essilor", "SINGLE_VISION", 999), stockStatus: "OUT_OF_STOCK" as const },
];

describe("lens finder recommendations", () => {
  it("only recommends the requested lens type and skips out-of-stock lenses", () => {
    const recs = recommendLenses(catalog, [], { lensType: "SINGLE_VISION", usage: ["general"], power: "low", brand: "any", budget: "value" });
    expect(recs.map((r) => r.productId)).toEqual(["cv-sv", "zs-sv"]);
  });

  it("prefers the requested brand", () => {
    const recs = recommendLenses(catalog, [], { lensType: "SINGLE_VISION", usage: [], power: "low", brand: "zeiss", budget: "value" });
    expect(recs[0]?.productId).toBe("zs-sv");
  });

  it("chooses thinner lenses for stronger powers and coatings for usage", () => {
    const [rec] = recommendLenses(catalog, [], { lensType: "SINGLE_VISION", usage: ["screens"], power: "high", brand: "clearview", budget: "balanced" });
    expect(rec?.indexCode).toBe("1.67");
    expect(rec?.coatingCode).toBe("BLUE");
    expect(rec?.unitPrice).toBe(rupees(1499 + 1800 + 600));
    const [outdoor] = recommendLenses(catalog, [], { lensType: "SINGLE_VISION", usage: ["outdoor"], power: "medium", brand: "clearview", budget: "balanced" });
    expect(outdoor?.coatingCode).toBe("PHOTO");
    expect(outdoor?.indexCode).toBe("1.60");
  });

  it("falls back to the closest available index", () => {
    const [rec] = recommendLenses(catalog, [], { lensType: "SINGLE_VISION", usage: [], power: "very_high", brand: "clearview", budget: "value" });
    expect(rec?.indexCode).toBe("1.67");
  });

  it("returns nothing when no lens of that type exists", () => {
    expect(recommendLenses(catalog, [], { lensType: "OFFICE_DIGITAL", usage: [], power: "low", brand: "any", budget: "value" })).toEqual([]);
  });
});
