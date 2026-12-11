"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { bool, rupees, runAdmin, str } from "@/lib/actions/admin";
import { fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { TAGS } from "@/lib/services/settings";
import { shippingSchema, splitList } from "@/lib/validation/admin/catalog";

export async function saveShippingSettings(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("shipping:write", async ({ actor, ip }) => {
    const parsed = shippingSchema.safeParse({
      shippingFee: rupees(fd, "shippingFee") ?? 0,
      freeShippingThreshold: rupees(fd, "freeShippingThreshold"),
      serviceLocations: splitList(str(fd, "serviceLocations")),
      serviceablePincodePrefixes: splitList(str(fd, "serviceablePincodePrefixes").replace(/\s+/g, ",")),
      codEnabled: bool(fd, "codEnabled"),
      codMaxOrderValue: rupees(fd, "codMaxOrderValue"),
    });
    if (!parsed.success) {
      const res = fromZod(parsed.error);
      // Array item errors are keyed "serviceablePincodePrefixes.3" — surface them on the field.
      for (const key of Object.keys(res.fieldErrors ?? {})) {
        const base = key.split(".")[0]!;
        if (base !== key && res.fieldErrors && !res.fieldErrors[base]) res.fieldErrors[base] = res.fieldErrors[key]!;
      }
      return res;
    }
    const v = parsed.data;
    const before = await db.storeSettings.findUnique({
      where: { id: "default" },
      select: { shippingFee: true, freeShippingThreshold: true, serviceLocations: true, serviceablePincodePrefixes: true, codEnabled: true, codMaxOrderValue: true },
    });
    await db.storeSettings.upsert({ where: { id: "default" }, create: { id: "default", ...v }, update: v });
    await audit({ actorId: actor.id, action: "settings.shipping.update", entityType: "StoreSettings", entityId: "default", metadata: { before: before ?? null, after: v }, ipAddress: ip });
    updateTag(TAGS.settings);
    return ok(undefined, "Shipping settings saved");
  });
}
