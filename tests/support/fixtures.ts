import type { PricingProduct, PricingRuleInput } from "@/lib/pricing/engine";

export const rupees = (r: number) => Math.round(r * 100);

export function makeProduct(overrides: Partial<PricingProduct> = {}): PricingProduct {
  return {
    id: "p1",
    brandId: "brand-cv",
    lensType: "SINGLE_VISION",
    regularPrice: rupees(1499),
    salePrice: null,
    minSph: -10,
    maxSph: 8,
    maxCyl: 4,
    options: [
      { lensOptionId: "idx-150", kind: "INDEX", code: "1.50", name: "1.50 Standard", isActive: true, isDefault: true, priceDelta: null, defaultPriceDelta: 0 },
      { lensOptionId: "idx-160", kind: "INDEX", code: "1.60", name: "1.60 Thin", isActive: true, isDefault: false, priceDelta: null, defaultPriceDelta: rupees(800) },
      { lensOptionId: "idx-167", kind: "INDEX", code: "1.67", name: "1.67 Extra Thin", isActive: true, isDefault: false, priceDelta: rupees(2000), defaultPriceDelta: rupees(1800) },
      { lensOptionId: "idx-174", kind: "INDEX", code: "1.74", name: "1.74 Ultra Thin", isActive: false, isDefault: false, priceDelta: null, defaultPriceDelta: rupees(3500) },
      { lensOptionId: "coat-ar", kind: "COATING", code: "BASIC_AR", name: "Basic AR", isActive: true, isDefault: true, priceDelta: null, defaultPriceDelta: 0 },
      { lensOptionId: "coat-blue", kind: "COATING", code: "BLUE", name: "Blue Protection", isActive: true, isDefault: false, priceDelta: null, defaultPriceDelta: rupees(600) },
    ],
    ...overrides,
  };
}

export function makeRule(overrides: Partial<PricingRuleInput> = {}): PricingRuleInput {
  return {
    id: "r1",
    name: "Rule",
    isActive: true,
    priority: 0,
    brandId: null,
    lensType: null,
    lensOptionId: null,
    minAbsSph: null,
    minAbsCyl: null,
    adjustmentType: "FIXED",
    adjustmentValue: 0,
    requiresQuote: false,
    ...overrides,
  };
}
