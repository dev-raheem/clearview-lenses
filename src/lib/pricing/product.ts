import type { LensOptionKind, LensType } from "@/generated/prisma/enums";
import type { PricingProduct } from "./engine";

/** Minimal catalogue shape needed for pricing. Client-safe (no server imports). */
export type PriceableProduct = {
  id: string;
  lensType: LensType;
  regularPrice: number;
  salePrice: number | null;
  minSph: number;
  maxSph: number;
  maxCyl: number;
  brand: { id: string };
  options: {
    lensOptionId: string;
    kind: LensOptionKind;
    code: string;
    name: string;
    isActive: boolean;
    isDefault: boolean;
    priceDelta: number | null;
    defaultPriceDelta: number;
  }[];
};

export function toPricingProduct(p: PriceableProduct): PricingProduct {
  return {
    id: p.id,
    brandId: p.brand.id,
    lensType: p.lensType,
    regularPrice: p.regularPrice,
    salePrice: p.salePrice,
    minSph: p.minSph,
    maxSph: p.maxSph,
    maxCyl: p.maxCyl,
    options: p.options.map((o) => ({
      lensOptionId: o.lensOptionId,
      kind: o.kind,
      code: o.code,
      name: o.name,
      isActive: o.isActive,
      isDefault: o.isDefault,
      priceDelta: o.priceDelta,
      defaultPriceDelta: o.defaultPriceDelta,
    })),
  };
}
