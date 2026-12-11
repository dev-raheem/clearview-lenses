"use server";

import { refresh, updateTag } from "next/cache";
import { bool, int, rupees, runAdmin, str } from "@/lib/actions/admin";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/actions/result";
import { isRazorpayConfigured } from "@/lib/env";
import { loadSettingsUncached, TAGS } from "@/lib/services/settings";
import { saveStoreSettings } from "@/lib/services/admin/settings";
import { storeSettingsSchema } from "@/lib/validation/admin/settings";

function json(fd: FormData, key: string): unknown {
  try {
    return JSON.parse(str(fd, key) || "null");
  } catch {
    return null;
  }
}

/** Groups nested Zod paths onto the form field that shows them. */
function formErrors(errors: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(errors)) {
    const key = k.startsWith("serviceLocations") ? "serviceLocations" : k;
    out[key] ??= v;
  }
  return out;
}

export async function saveSettingsAction(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("settings:write", async ({ actor, ip }) => {
    const taxRaw = str(fd, "taxRate");
    const taxRate = taxRaw === "" ? NaN : Number(taxRaw);
    const codMax = rupees(fd, "codMaxOrderValue");
    const warrantyMonths = int(fd, "warrantyMonths");
    const retention = int(fd, "prescriptionRetentionDays");

    const pre: Record<string, string> = {};
    if (!Number.isFinite(taxRate)) pre.taxRate = "Enter the tax rate as a number, e.g. 5";
    if (codMax !== null && (Number.isNaN(codMax) || codMax < 0)) pre.codMaxOrderValue = "Enter an amount in rupees, or leave empty for no limit";
    if (warrantyMonths !== null && Number.isNaN(warrantyMonths)) pre.warrantyMonths = "Enter whole months";
    if (retention === null || Number.isNaN(retention)) pre.prescriptionRetentionDays = "Enter the number of days";
    if (Object.keys(pre).length) return fail("Please correct the highlighted fields.", pre);

    const logo = json(fd, "logo");
    const parsed = storeSettingsSchema.safeParse({
      businessName: str(fd, "businessName"),
      tagline: str(fd, "tagline"),
      logoUrl: Array.isArray(logo) && typeof logo[0] === "string" ? logo[0] : null,
      phone: str(fd, "phone"),
      whatsappNumber: str(fd, "whatsappNumber"),
      email: str(fd, "email"),
      address: str(fd, "address"),
      serviceLocations: str(fd, "serviceLocations")
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean),
      taxRate,
      pricesIncludeTax: bool(fd, "pricesIncludeTax"),
      gstin: str(fd, "gstin"),
      onlinePaymentEnabled: bool(fd, "onlinePaymentEnabled"),
      codEnabled: bool(fd, "codEnabled"),
      codMaxOrderValue: codMax,
      returnPolicy: str(fd, "returnPolicy"),
      warrantyInfo: str(fd, "warrantyInfo"),
      warrantyMonths,
      prescriptionRetentionDays: retention,
      trustBadges: json(fd, "trustBadges") ?? [],
      socialLinks: {
        instagram: str(fd, "socialLinks.instagram"),
        facebook: str(fd, "socialLinks.facebook"),
        youtube: str(fd, "socialLinks.youtube"),
        x: str(fd, "socialLinks.x"),
      },
      footerAbout: str(fd, "footerAbout"),
    });
    if (!parsed.success) return fail("Please correct the highlighted fields.", formErrors(zodFieldErrors(parsed.error)));
    const input = parsed.data;

    if (!input.onlinePaymentEnabled && !input.codEnabled) {
      return fail("At least one payment method must stay enabled.", { onlinePaymentEnabled: "Enable online payment or cash on delivery" });
    }
    const current = await loadSettingsUncached();
    if (input.onlinePaymentEnabled && !current.onlinePaymentEnabled && !isRazorpayConfigured()) {
      return fail("Razorpay keys are not configured on the server.", { onlinePaymentEnabled: "Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server environment first" });
    }
    const badgeKeys = new Set<string>();
    for (const [i, b] of input.trustBadges.entries()) {
      if (badgeKeys.has(b.key)) return fail("Two trust badges share the same key.", { [`trustBadges.${i}.title`]: "Duplicate badge" });
      badgeKeys.add(b.key);
    }

    const { changed } = await saveStoreSettings(actor, input, ip);
    updateTag(TAGS.settings);
    refresh();
    return ok(undefined, changed.length ? "Settings saved" : "No changes to save");
  });
}
