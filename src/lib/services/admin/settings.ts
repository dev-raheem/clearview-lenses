import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { env, isRazorpayConfigured } from "@/lib/env";
import type { CurrentUser } from "@/lib/auth/session";
import type { StoreSettingsInput } from "@/lib/validation/admin/settings";
import { loadSettingsUncached, type PublicSettings } from "@/lib/services/settings";

/** Integration status for the Settings page. Reports presence only – never secret values. */
export function integrationStatus() {
  const e = env();
  const site = e.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    razorpayKeys: isRazorpayConfigured(),
    razorpayKeyMode: e.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? ("live" as const) : e.RAZORPAY_KEY_ID?.startsWith("rzp_test_") ? ("test" as const) : null,
    razorpayWebhookSecret: Boolean(e.RAZORPAY_WEBHOOK_SECRET),
    webhookUrl: `${site}/api/webhooks/razorpay`,
    emailProvider: e.EMAIL_PROVIDER === "resend" && e.RESEND_API_KEY ? "Resend" : e.NODE_ENV === "production" ? "Not configured" : "Development mailbox",
    storageDriver: e.STORAGE_DRIVER === "supabase" ? "Supabase Storage (private bucket)" : "Local private storage",
    cronSecret: Boolean(e.CRON_SECRET),
  };
}

export async function loadSettingsForForm(): Promise<PublicSettings> {
  return loadSettingsUncached();
}

const TRACKED: (keyof StoreSettingsInput)[] = [
  "businessName", "tagline", "logoUrl", "phone", "whatsappNumber", "email", "address", "serviceLocations", "taxRate", "pricesIncludeTax", "gstin",
  "onlinePaymentEnabled", "codEnabled", "codMaxOrderValue", "returnPolicy", "warrantyInfo", "warrantyMonths", "prescriptionRetentionDays",
  "trustBadges", "socialLinks", "footerAbout",
];

/** Updates only the fields owned by the Settings module (shipping fees and serviceable PIN codes are managed under Shipping). */
export async function saveStoreSettings(actor: CurrentUser, input: StoreSettingsInput, ip: string | null) {
  const before = await loadSettingsUncached();
  const data = {
    businessName: input.businessName,
    tagline: input.tagline,
    logoUrl: input.logoUrl,
    phone: input.phone,
    whatsappNumber: input.whatsappNumber,
    email: input.email,
    address: input.address,
    serviceLocations: input.serviceLocations,
    taxRate: input.taxRate,
    pricesIncludeTax: input.pricesIncludeTax,
    gstin: input.gstin,
    onlinePaymentEnabled: input.onlinePaymentEnabled,
    codEnabled: input.codEnabled,
    codMaxOrderValue: input.codMaxOrderValue,
    returnPolicy: input.returnPolicy,
    warrantyInfo: input.warrantyInfo,
    warrantyMonths: input.warrantyMonths,
    prescriptionRetentionDays: input.prescriptionRetentionDays,
    trustBadges: input.trustBadges,
    socialLinks: input.socialLinks,
    footerAbout: input.footerAbout,
  };
  await db.storeSettings.upsert({ where: { id: "default" }, update: data, create: { id: "default", ...data } });

  const changed = TRACKED.filter((k) => JSON.stringify((before as Record<string, unknown>)[k] ?? null) !== JSON.stringify((data as Record<string, unknown>)[k] ?? null));
  await audit({ actorId: actor.id, action: "settings.updated", entityType: "store_settings", entityId: "default", metadata: { changed }, ipAddress: ip });
  return { changed };
}
