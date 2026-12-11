"use server";

import { updateTag } from "next/cache";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { bool, int, optStr, rupees, runAdmin, str } from "@/lib/actions/admin";
import { fail, fromZod, ok, type ActionResult } from "@/lib/actions/result";
import { previewPrice, type PricePreview } from "@/lib/services/admin/catalog";
import { TAGS } from "@/lib/services/settings";
import { decimal, lensOptionSchema, pricePreviewSchema, pricingRuleSchema } from "@/lib/validation/admin/catalog";

// ───────────── Lens options ─────────────

export async function saveLensOption(optionId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const existing = optionId ? await db.lensOption.findUnique({ where: { id: optionId }, select: { kind: true } }) : null;
    if (optionId && !existing) return fail("This lens option no longer exists.");
    // The kind of an existing option is fixed: products store one default per kind.
    const kind = existing?.kind ?? str(fd, "kind");
    const parsed = lensOptionSchema.safeParse({
      kind,
      code: str(fd, "code"),
      name: str(fd, "name"),
      description: optStr(fd, "description"),
      indexValue: kind === "INDEX" ? decimal(str(fd, "indexValue")) : null,
      defaultPriceDelta: rupees(fd, "defaultPriceDelta") ?? 0,
      isActive: bool(fd, "isActive"),
      sortOrder: int(fd, "sortOrder") ?? 0,
    });
    if (!parsed.success) return fromZod(parsed.error);
    const v = parsed.data;

    const clash = await db.lensOption.findFirst({ where: { kind: v.kind, code: v.code, ...(optionId ? { NOT: { id: optionId } } : {}) }, select: { id: true } });
    if (clash) return fail("Please correct the highlighted fields.", { code: `Another ${v.kind === "INDEX" ? "index" : "coating"} option already uses this code` });

    const saved = optionId ? await db.lensOption.update({ where: { id: optionId }, data: v, select: { id: true } }) : await db.lensOption.create({ data: v, select: { id: true } });
    await audit({ actorId: actor.id, action: optionId ? "lens_option.update" : "lens_option.create", entityType: "LensOption", entityId: saved.id, metadata: { kind: v.kind, code: v.code, name: v.name, defaultPriceDelta: v.defaultPriceDelta, isActive: v.isActive }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, optionId ? "Lens option saved" : "Lens option created");
  });
}

export async function deleteLensOption(optionId: string): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const option = await db.lensOption.findUnique({ where: { id: optionId }, select: { name: true, code: true, kind: true, _count: { select: { products: true, pricingRules: true } } } });
    if (!option) return fail("Lens option not found.");
    if (option._count.products > 0 || option._count.pricingRules > 0) {
      const uses = [option._count.products ? `${option._count.products} product(s)` : null, option._count.pricingRules ? `${option._count.pricingRules} pricing rule(s)` : null].filter(Boolean).join(" and ");
      return fail(`“${option.name}” is used by ${uses}. Deactivate it instead so customers can no longer choose it.`);
    }
    await db.$transaction(async (tx) => {
      await tx.lensOption.delete({ where: { id: optionId } });
      await audit({ actorId: actor.id, action: "lens_option.delete", entityType: "LensOption", entityId: optionId, metadata: { kind: option.kind, code: option.code, name: option.name }, ipAddress: ip }, tx);
    });
    updateTag(TAGS.catalog);
    return ok(undefined, "Lens option deleted");
  });
}

export async function setLensOptionActive(optionId: string, active: boolean): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const option = await db.lensOption.findUnique({ where: { id: optionId }, select: { name: true } });
    if (!option) return fail("Lens option not found.");
    await db.lensOption.update({ where: { id: optionId }, data: { isActive: active } });
    await audit({ actorId: actor.id, action: active ? "lens_option.activate" : "lens_option.deactivate", entityType: "LensOption", entityId: optionId, metadata: { name: option.name }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, active ? "Lens option activated" : "Lens option deactivated");
  });
}

// ───────────── Pricing rules ─────────────

export async function savePricingRule(ruleId: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    if (ruleId && !(await db.pricingRule.findUnique({ where: { id: ruleId }, select: { id: true } }))) return fail("This pricing rule no longer exists.");
    const adjustmentType = str(fd, "adjustmentType");
    // FIXED values are entered in ₹ (stored as paise); PERCENT values are whole percentages.
    const adjustmentValue = adjustmentType === "PERCENT" ? int(fd, "adjustmentValue") : rupees(fd, "adjustmentValue");
    const parsed = pricingRuleSchema.safeParse({
      name: str(fd, "name"),
      description: optStr(fd, "description"),
      isActive: bool(fd, "isActive"),
      priority: int(fd, "priority") ?? 0,
      brandId: optStr(fd, "brandId"),
      lensType: optStr(fd, "lensType"),
      lensOptionId: optStr(fd, "lensOptionId"),
      minAbsSph: decimal(str(fd, "minAbsSph")),
      minAbsCyl: decimal(str(fd, "minAbsCyl")),
      adjustmentType,
      adjustmentValue: adjustmentValue ?? 0,
      requiresQuote: bool(fd, "requiresQuote"),
    });
    if (!parsed.success) return fromZod(parsed.error);
    const v = parsed.data;

    const errors: Record<string, string> = {};
    if (v.brandId && !(await db.brand.findUnique({ where: { id: v.brandId }, select: { id: true } }))) errors.brandId = "Select a valid brand";
    if (v.lensOptionId && !(await db.lensOption.findUnique({ where: { id: v.lensOptionId }, select: { id: true } }))) errors.lensOptionId = "Select a valid lens option";
    if (Object.keys(errors).length) return fail("Please correct the highlighted fields.", errors);

    const saved = ruleId ? await db.pricingRule.update({ where: { id: ruleId }, data: v, select: { id: true } }) : await db.pricingRule.create({ data: v, select: { id: true } });
    await audit({
      actorId: actor.id,
      action: ruleId ? "pricing_rule.update" : "pricing_rule.create",
      entityType: "PricingRule",
      entityId: saved.id,
      metadata: { name: v.name, adjustmentType: v.adjustmentType, adjustmentValue: v.adjustmentValue, requiresQuote: v.requiresQuote, isActive: v.isActive, priority: v.priority },
      ipAddress: ip,
    });
    updateTag(TAGS.catalog);
    return ok(undefined, ruleId ? "Pricing rule saved" : "Pricing rule created");
  });
}

export async function deletePricingRule(ruleId: string): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const rule = await db.pricingRule.findUnique({ where: { id: ruleId }, select: { name: true } });
    if (!rule) return fail("Pricing rule not found.");
    await db.$transaction(async (tx) => {
      await tx.pricingRule.delete({ where: { id: ruleId } });
      await audit({ actorId: actor.id, action: "pricing_rule.delete", entityType: "PricingRule", entityId: ruleId, metadata: { name: rule.name }, ipAddress: ip }, tx);
    });
    updateTag(TAGS.catalog);
    return ok(undefined, "Pricing rule deleted");
  });
}

export async function setPricingRuleActive(ruleId: string, active: boolean): Promise<ActionResult> {
  return runAdmin("catalog:write", async ({ actor, ip }) => {
    const rule = await db.pricingRule.findUnique({ where: { id: ruleId }, select: { name: true } });
    if (!rule) return fail("Pricing rule not found.");
    await db.pricingRule.update({ where: { id: ruleId }, data: { isActive: active } });
    await audit({ actorId: actor.id, action: active ? "pricing_rule.activate" : "pricing_rule.deactivate", entityType: "PricingRule", entityId: ruleId, metadata: { name: rule.name }, ipAddress: ip });
    updateTag(TAGS.catalog);
    return ok(undefined, active ? "Rule activated" : "Rule deactivated");
  });
}

// ───────────── Price preview ─────────────

/** Runs the real pricing engine on fresh database data. Read-only: nothing is saved or audited. */
export async function runPricePreview(input: { productId: string; indexOptionId: string | null; coatingOptionId: string | null; sph: string; cyl: string }): Promise<ActionResult<PricePreview>> {
  return runAdmin("catalog:write", async () => {
    const parsed = pricePreviewSchema.safeParse({
      productId: input.productId,
      indexOptionId: input.indexOptionId || null,
      coatingOptionId: input.coatingOptionId || null,
      sph: decimal(String(input.sph ?? "")),
      cyl: decimal(String(input.cyl ?? "")),
    });
    if (!parsed.success) return fromZod(parsed.error, "Check the preview inputs.");
    const result = await previewPrice(parsed.data);
    if (!result) return fail("Product not found.");
    return ok(result);
  });
}
