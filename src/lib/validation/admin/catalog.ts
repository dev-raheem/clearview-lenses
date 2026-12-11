import { z } from "zod";

/** Admin catalogue validation. Money values are integer paise (parsed from ₹ inputs in the actions). */

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(80, "Slug is too long")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens only");

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .nullable()
    .transform((v) => (v ? v : null));

const paise = (label: string) =>
  z
    .number({ error: `Enter a valid ${label}` })
    .int(`Enter a valid ${label}`)
    .min(0, `${label[0]!.toUpperCase()}${label.slice(1)} cannot be negative`)
    .max(1_000_000_00, `${label[0]!.toUpperCase()}${label.slice(1)} is too large`);

export const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^\/(images|media)\//.test(v) || /^https:\/\//.test(v), { message: "Invalid image URL" });

const optionalImage = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\/(images|media)\//.test(v) || /^https:\/\//.test(v), { message: "Invalid image URL" });

export const LENS_TYPES = ["SINGLE_VISION", "PROGRESSIVE", "OFFICE_DIGITAL"] as const;
export const STOCK_STATUSES = ["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "MADE_TO_ORDER"] as const;

export const productSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a product name").max(160),
    slug: slugSchema,
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(2, "Enter a SKU")
      .max(40, "SKU is too long")
      .regex(/^[A-Z0-9._-]+$/, "Use letters, numbers, dots, dashes or underscores"),
    brandId: z.string().min(1, "Select a brand"),
    categoryIds: z.array(z.string().min(1)).max(20),
    lensType: z.enum(LENS_TYPES, { error: "Select a lens type" }),
    shortDescription: nullableText(240),
    description: nullableText(5000),
    features: z.array(z.string().trim().min(1).max(120, "Each feature must be 120 characters or fewer")).max(12, "Up to 12 features"),
    regularPrice: paise("regular price").min(100, "Regular price must be at least ₹1"),
    salePrice: paise("sale price").nullable(),
    stockStatus: z.enum(STOCK_STATUSES),
    stockQuantity: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(0).max(100_000).nullable(),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    requiresPrescription: z.boolean(),
    minSph: z.number({ error: "Enter a number" }).min(-30, "Minimum SPH must be ≥ −30").max(0, "Minimum SPH must be 0 or negative"),
    maxSph: z.number({ error: "Enter a number" }).min(0, "Maximum SPH must be 0 or positive").max(30, "Maximum SPH must be ≤ +30"),
    maxCyl: z.number({ error: "Enter a number" }).min(0, "Maximum CYL must be 0 or more").max(10, "Maximum CYL must be ≤ 10"),
    seoTitle: nullableText(120),
    seoDescription: nullableText(300),
    images: z.array(imageUrlSchema).max(12, "Up to 12 images"),
    lensOptions: z
      .array(z.object({ lensOptionId: z.string().min(1), priceDelta: z.number().int().min(-1_000_000_00).max(1_000_000_00).nullable(), isDefault: z.boolean() }))
      .max(60),
  })
  .superRefine((v, ctx) => {
    if (v.salePrice !== null && v.salePrice >= v.regularPrice) {
      ctx.addIssue({ code: "custom", path: ["salePrice"], message: "Sale price must be lower than the regular price" });
    }
    if (Number.isNaN(v.salePrice)) ctx.addIssue({ code: "custom", path: ["salePrice"], message: "Enter a valid sale price" });
  });

export type ProductInput = z.infer<typeof productSchema>;

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  slug: slugSchema,
  description: nullableText(500),
  imageUrl: optionalImage,
  isActive: z.boolean(),
  sortOrder: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(0).max(9999),
  seoTitle: nullableText(120),
  seoDescription: nullableText(300),
});

export const brandSchema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(80),
  slug: slugSchema,
  tagline: nullableText(120),
  description: nullableText(1000),
  logoUrl: optionalImage,
  imageUrl: optionalImage,
  isActive: z.boolean(),
  sortOrder: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(0).max(9999),
});

export const lensOptionSchema = z
  .object({
    kind: z.enum(["INDEX", "COATING"]),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, "Enter a code")
      .max(30)
      .regex(/^[A-Z0-9._-]+$/, "Use letters, numbers, dots, dashes or underscores"),
    name: z.string().trim().min(2, "Enter a name").max(60),
    description: nullableText(240),
    indexValue: z.number({ error: "Enter a refractive index, e.g. 1.6" }).min(1.4, "Index must be between 1.40 and 2.00").max(2, "Index must be between 1.40 and 2.00").nullable(),
    defaultPriceDelta: z.number({ error: "Enter a valid amount" }).int().min(-1_000_000_00).max(1_000_000_00),
    isActive: z.boolean(),
    sortOrder: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(0).max(9999),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "INDEX" && v.indexValue === null) ctx.addIssue({ code: "custom", path: ["indexValue"], message: "Enter the refractive index for an index option" });
  });

export const pricingRuleSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a rule name").max(120),
    description: nullableText(300),
    isActive: z.boolean(),
    priority: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(-1000).max(1000),
    brandId: z.string().nullable(),
    lensType: z.enum(LENS_TYPES).nullable(),
    lensOptionId: z.string().nullable(),
    minAbsSph: z.number({ error: "Enter a number" }).min(0).max(30, "Must be 30 or less").nullable(),
    minAbsCyl: z.number({ error: "Enter a number" }).min(0).max(10, "Must be 10 or less").nullable(),
    adjustmentType: z.enum(["FIXED", "PERCENT"]),
    adjustmentValue: z.number({ error: "Enter a valid value" }).int("Enter a whole number"),
    requiresQuote: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.adjustmentType === "PERCENT" && (v.adjustmentValue < -100 || v.adjustmentValue > 100)) {
      ctx.addIssue({ code: "custom", path: ["adjustmentValue"], message: "Percentage must be between −100 and 100" });
    }
    if (v.adjustmentType === "FIXED" && Math.abs(v.adjustmentValue) > 1_000_000_00) {
      ctx.addIssue({ code: "custom", path: ["adjustmentValue"], message: "Amount is too large" });
    }
    if (v.adjustmentValue === 0 && !v.requiresQuote) {
      ctx.addIssue({ code: "custom", path: ["adjustmentValue"], message: "Enter an adjustment, or mark the rule as requiring a price confirmation" });
    }
  });

export const shippingSchema = z.object({
  shippingFee: paise("shipping fee"),
  freeShippingThreshold: paise("free-shipping threshold").nullable(),
  serviceLocations: z.array(z.string().trim().min(2).max(60)).min(1, "Enter at least one service location").max(30),
  serviceablePincodePrefixes: z
    .array(z.string().trim().regex(/^\d{1,6}$/, "PIN code prefixes must be 1–6 digits"))
    .max(200, "Too many prefixes"),
  codEnabled: z.boolean(),
  codMaxOrderValue: paise("COD limit").nullable(),
});

export const pricePreviewSchema = z.object({
  productId: z.string().min(1, "Choose a product"),
  indexOptionId: z.string().nullable(),
  coatingOptionId: z.string().nullable(),
  sph: z.number().min(-30).max(30).nullable(),
  cyl: z.number().min(-10).max(10).nullable(),
});

/** Splits a comma / newline separated list into trimmed, de-duplicated values. */
export function splitList(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

/** Parses an optional decimal number field ("" → null, invalid → NaN). */
export function decimal(value: string): number | null {
  const v = value.trim().replace("−", "-").replace(/^\+/, "");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

/** Parses the JSON array posted by ImageUploader. "" → [], malformed → null. */
export function parseImageField(raw: string): string[] | null {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "").map((v) => v.trim()) : null;
  } catch {
    return null;
  }
}
