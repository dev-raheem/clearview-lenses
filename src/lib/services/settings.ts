import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";

export const TAGS = {
  settings: "settings",
  content: "content",
  catalog: "catalog",
  pages: "pages",
  reviews: "reviews",
} as const;

export const trustBadgeSchema = z.object({
  key: z.string(),
  title: z.string(),
  subtitle: z.string().default(""),
  enabled: z.boolean().default(true),
});
export type TrustBadge = z.infer<typeof trustBadgeSchema>;

export const socialLinksSchema = z.object({
  instagram: z.string().url().optional().or(z.literal("")),
  facebook: z.string().url().optional().or(z.literal("")),
  youtube: z.string().url().optional().or(z.literal("")),
  x: z.string().url().optional().or(z.literal("")),
});
export type SocialLinks = z.infer<typeof socialLinksSchema>;

export type PublicSettings = {
  businessName: string;
  tagline: string;
  logoUrl: string | null;
  phone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  serviceLocations: string[];
  serviceablePincodePrefixes: string[];
  currency: string;
  taxRate: number;
  pricesIncludeTax: boolean;
  gstin: string | null;
  shippingFee: number;
  freeShippingThreshold: number | null;
  codEnabled: boolean;
  codMaxOrderValue: number | null;
  onlinePaymentEnabled: boolean;
  returnPolicy: string;
  warrantyInfo: string;
  warrantyMonths: number | null;
  prescriptionRetentionDays: number;
  socialLinks: SocialLinks;
  trustBadges: TrustBadge[];
  footerAbout: string;
};

export const DEFAULT_SETTINGS: PublicSettings = {
  businessName: "ClearView Lenses",
  tagline: "See Better. Live Better.",
  logoUrl: null,
  phone: "",
  whatsappNumber: "",
  email: "",
  address: "",
  serviceLocations: ["Lucknow"],
  serviceablePincodePrefixes: ["226"],
  currency: "INR",
  taxRate: 5,
  pricesIncludeTax: true,
  gstin: null,
  shippingFee: 0,
  freeShippingThreshold: null,
  codEnabled: true,
  codMaxOrderValue: null,
  onlinePaymentEnabled: true,
  returnPolicy: "",
  warrantyInfo: "",
  warrantyMonths: null,
  prescriptionRetentionDays: 730,
  socialLinks: {},
  trustBadges: [],
  footerAbout: "",
};

/** Store settings are read on almost every page – cached and invalidated by tag when an admin saves. */
export async function getSettings(): Promise<PublicSettings> {
  "use cache";
  cacheTag(TAGS.settings);
  cacheLife("hours");
  return loadSettingsUncached();
}

export async function loadSettingsUncached(): Promise<PublicSettings> {
  const row = await db.storeSettings.findUnique({ where: { id: "default" } });
  if (!row) return DEFAULT_SETTINGS;
  const badges = z.array(trustBadgeSchema).safeParse(row.trustBadges);
  const social = socialLinksSchema.safeParse(row.socialLinks);
  return {
    businessName: row.businessName,
    tagline: row.tagline,
    logoUrl: row.logoUrl,
    phone: row.phone,
    whatsappNumber: row.whatsappNumber,
    email: row.email,
    address: row.address,
    serviceLocations: row.serviceLocations,
    serviceablePincodePrefixes: row.serviceablePincodePrefixes,
    currency: row.currency,
    taxRate: row.taxRate,
    pricesIncludeTax: row.pricesIncludeTax,
    gstin: row.gstin,
    shippingFee: row.shippingFee,
    freeShippingThreshold: row.freeShippingThreshold,
    codEnabled: row.codEnabled,
    codMaxOrderValue: row.codMaxOrderValue,
    onlinePaymentEnabled: row.onlinePaymentEnabled,
    returnPolicy: row.returnPolicy,
    warrantyInfo: row.warrantyInfo,
    warrantyMonths: row.warrantyMonths,
    prescriptionRetentionDays: row.prescriptionRetentionDays,
    socialLinks: social.success ? social.data : {},
    trustBadges: badges.success ? badges.data : [],
    footerAbout: row.footerAbout,
  };
}

export function isServiceablePincode(settings: Pick<PublicSettings, "serviceablePincodePrefixes">, pincode: string): boolean {
  const prefixes = settings.serviceablePincodePrefixes.filter(Boolean);
  if (prefixes.length === 0) return true;
  return prefixes.some((p) => pincode.startsWith(p));
}
