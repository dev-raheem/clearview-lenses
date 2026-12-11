/**
 * Pricing engine – pure functions, no I/O. The server always recomputes prices with this
 * module from database records; prices submitted by the browser are never trusted.
 */
import type { AdjustmentType, LensOptionKind, LensType } from "@/generated/prisma/enums";

export type PricingOption = {
  lensOptionId: string;
  kind: LensOptionKind;
  code: string;
  name: string;
  isActive: boolean;
  isDefault: boolean;
  /** Product-specific surcharge in paise; falls back to defaultPriceDelta when null. */
  priceDelta: number | null;
  defaultPriceDelta: number;
};

export type PricingProduct = {
  id: string;
  brandId: string;
  lensType: LensType;
  regularPrice: number;
  salePrice: number | null;
  minSph: number;
  maxSph: number;
  maxCyl: number;
  options: PricingOption[];
};

export type PricingRuleInput = {
  id: string;
  name: string;
  isActive: boolean;
  priority: number;
  brandId: string | null;
  lensType: LensType | null;
  lensOptionId: string | null;
  minAbsSph: number | null;
  minAbsCyl: number | null;
  adjustmentType: AdjustmentType;
  adjustmentValue: number;
  requiresQuote: boolean;
};

export type PrescriptionPowers = {
  rightSph?: number | null;
  rightCyl?: number | null;
  leftSph?: number | null;
  leftCyl?: number | null;
};

export type LensSelection = {
  indexOptionId?: string | null;
  coatingOptionId?: string | null;
};

export type PriceLine = { kind: "base" | "option" | "rule"; label: string; amount: number };

export type PriceBreakdown = {
  unitPrice: number;
  /** Price before sale discount, for strike-through display. Null when not on sale. */
  compareAtPrice: number | null;
  lines: PriceLine[];
  index: PricingOption | null;
  coating: PricingOption | null;
  requiresQuote: boolean;
  quoteReasons: string[];
};

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

function optionPrice(o: PricingOption): number {
  return o.priceDelta ?? o.defaultPriceDelta;
}

function pick(product: PricingProduct, kind: LensOptionKind, requestedId: string | null | undefined): PricingOption | null {
  const available = product.options.filter((o) => o.kind === kind && o.isActive);
  if (available.length === 0) {
    if (requestedId) throw new ConfigurationError(`This lens does not offer ${kind === "INDEX" ? "index" : "coating"} options.`);
    return null;
  }
  if (requestedId) {
    const match = available.find((o) => o.lensOptionId === requestedId);
    if (!match) throw new ConfigurationError(`The selected ${kind === "INDEX" ? "lens index" : "coating"} is not available for this lens.`);
    return match;
  }
  return available.find((o) => o.isDefault) ?? [...available].sort((a, b) => optionPrice(a) - optionPrice(b))[0]!;
}

/** Validates the selection against the product and fills in defaults. Throws ConfigurationError on invalid combinations. */
export function resolveSelection(product: PricingProduct, selection: LensSelection) {
  return {
    index: pick(product, "INDEX", selection.indexOptionId),
    coating: pick(product, "COATING", selection.coatingOptionId),
  };
}

export function maxAbs(...values: (number | null | undefined)[]): number {
  return values.reduce<number>((m, v) => (typeof v === "number" && Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0);
}

function hasPowers(rx: PrescriptionPowers | null | undefined): rx is PrescriptionPowers {
  return !!rx && [rx.rightSph, rx.leftSph, rx.rightCyl, rx.leftCyl].some((v) => typeof v === "number");
}

function ruleMatches(rule: PricingRuleInput, product: PricingProduct, selectedIds: string[], rx: PrescriptionPowers | null | undefined): boolean {
  if (!rule.isActive) return false;
  if (rule.brandId && rule.brandId !== product.brandId) return false;
  if (rule.lensType && rule.lensType !== product.lensType) return false;
  if (rule.lensOptionId && !selectedIds.includes(rule.lensOptionId)) return false;
  if (rule.minAbsSph !== null || rule.minAbsCyl !== null) {
    // Prescription-complexity rules only apply once powers are known.
    if (!hasPowers(rx)) return false;
    if (rule.minAbsSph !== null && maxAbs(rx.rightSph, rx.leftSph) < rule.minAbsSph) return false;
    if (rule.minAbsCyl !== null && maxAbs(rx.rightCyl, rx.leftCyl) < rule.minAbsCyl) return false;
  }
  return true;
}

export function isWithinProductRange(product: PricingProduct, rx: PrescriptionPowers | null | undefined): boolean {
  if (!hasPowers(rx)) return true;
  const sphs = [rx.rightSph, rx.leftSph].filter((v): v is number => typeof v === "number");
  if (sphs.some((s) => s < product.minSph || s > product.maxSph)) return false;
  if (maxAbs(rx.rightCyl, rx.leftCyl) > product.maxCyl) return false;
  return true;
}

/** Price for one pair of lenses with the given configuration. */
export function calculateUnitPrice(
  product: PricingProduct,
  selection: LensSelection,
  rules: PricingRuleInput[],
  prescription?: PrescriptionPowers | null,
): PriceBreakdown {
  const { index, coating } = resolveSelection(product, selection);
  const base = product.salePrice !== null && product.salePrice < product.regularPrice ? product.salePrice : product.regularPrice;
  const lines: PriceLine[] = [{ kind: "base", label: "Lens pair", amount: base }];

  let optionsTotal = 0;
  for (const opt of [index, coating]) {
    if (!opt) continue;
    const amount = optionPrice(opt);
    optionsTotal += amount;
    if (amount !== 0) lines.push({ kind: "option", label: opt.name, amount });
  }

  const preRuleSubtotal = base + optionsTotal;
  const selectedIds = [index?.lensOptionId, coating?.lensOptionId].filter((v): v is string => !!v);
  const quoteReasons: string[] = [];
  let rulesTotal = 0;

  const applicable = rules
    .filter((r) => ruleMatches(r, product, selectedIds, prescription))
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));

  for (const rule of applicable) {
    if (rule.requiresQuote) quoteReasons.push(rule.name);
    const amount = rule.adjustmentType === "PERCENT" ? Math.round((preRuleSubtotal * rule.adjustmentValue) / 100) : rule.adjustmentValue;
    if (amount !== 0) {
      rulesTotal += amount;
      lines.push({ kind: "rule", label: rule.name, amount });
    }
  }

  if (!isWithinProductRange(product, prescription)) {
    quoteReasons.push("Prescription is outside the standard range for this lens");
  }

  const unitPrice = Math.max(0, preRuleSubtotal + rulesTotal);
  const onSale = base < product.regularPrice;
  return {
    unitPrice,
    compareAtPrice: onSale ? Math.max(0, product.regularPrice + optionsTotal + rulesTotal) : null,
    lines,
    index,
    coating,
    requiresQuote: quoteReasons.length > 0,
    quoteReasons,
  };
}

/** Lowest price a product can be bought for (base price + cheapest active option of each kind). */
export function startingPrice(product: PricingProduct): number {
  const base = product.salePrice !== null && product.salePrice < product.regularPrice ? product.salePrice : product.regularPrice;
  const cheapest = (kind: LensOptionKind) => {
    const prices = product.options.filter((o) => o.kind === kind && o.isActive).map(optionPrice);
    return prices.length ? Math.min(...prices) : 0;
  };
  return base + cheapest("INDEX") + cheapest("COATING");
}
