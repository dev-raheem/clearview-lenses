import { z } from "zod";
import { normalizeWhatsAppNumber } from "@/lib/whatsapp";

const optionalHttpsUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https:\/\/[^\s]+$/.test(v), { message: "Use a full https:// link" });

export const trustBadgeInputSchema = z.object({
  key: z.string().trim().min(1).max(40).regex(/^[a-z0-9-_]+$/),
  title: z.string().trim().min(2, "Badge title is required").max(40),
  subtitle: z.string().trim().max(80),
  enabled: z.boolean(),
});

export const storeSettingsSchema = z.object({
  businessName: z.string().trim().min(2, "Enter the business name").max(80),
  tagline: z.string().trim().max(120),
  logoUrl: z.string().trim().max(500).nullable(),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === "" || /^\+?[\d\s-]{8,18}$/.test(v), { message: "Enter a valid phone number" }),
  whatsappNumber: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === "" || normalizeWhatsAppNumber(v) !== null, { message: "Enter a valid WhatsApp number with country code, e.g. 91 98765 43210" })
    .transform((v) => (v === "" ? "" : normalizeWhatsAppNumber(v)!)),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .refine((v) => v === "" || z.email().safeParse(v).success, { message: "Enter a valid email" }),
  address: z.string().trim().max(300),
  serviceLocations: z.array(z.string().trim().min(2).max(60)).min(1, "Add at least one service location").max(20),
  taxRate: z.number().min(0, "Tax rate cannot be negative").max(28, "GST rate cannot exceed 28%"),
  pricesIncludeTax: z.boolean(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v), { message: "Enter a valid 15-character GSTIN" })
    .transform((v) => (v === "" ? null : v)),
  onlinePaymentEnabled: z.boolean(),
  codEnabled: z.boolean(),
  codMaxOrderValue: z.number().int().min(0).nullable(),
  returnPolicy: z.string().trim().max(5000),
  warrantyInfo: z.string().trim().max(3000),
  warrantyMonths: z.number().int().min(0).max(120).nullable(),
  prescriptionRetentionDays: z.number().int().min(30, "Minimum 30 days").max(3650, "Maximum 10 years (3650 days)"),
  trustBadges: z.array(trustBadgeInputSchema).max(8),
  socialLinks: z.object({ instagram: optionalHttpsUrl, facebook: optionalHttpsUrl, youtube: optionalHttpsUrl, x: optionalHttpsUrl }),
  footerAbout: z.string().trim().max(600),
});

export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;
