"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { resolveSelection } from "@/lib/pricing/engine";
import { getActiveCatalog, getPricingRules, toPricingProduct } from "@/lib/services/catalog";
import { finderAnswersSchema, recommendLenses, type Recommendation } from "@/lib/finder/recommend";
import { fail, ok, toActionError, type ActionResult } from "./result";

export async function recommendLensesAction(answers: unknown): Promise<ActionResult<Recommendation[]>> {
  try {
    const parsed = finderAnswersSchema.safeParse(answers);
    if (!parsed.success) return fail("Please answer all the questions.");
    const r = await rateLimit("finder", clientIp(await headers()), { limit: 40, windowSeconds: 60 });
    if (!r.allowed) return fail("Too many requests. Please wait a moment.");
    const [catalog, rules] = await Promise.all([getActiveCatalog(), getPricingRules()]);
    return ok(recommendLenses(catalog, rules, parsed.data));
  } catch (error) {
    return toActionError(error);
  }
}

const saveSchema = z.object({
  productId: z.string().min(1).max(40),
  indexOptionId: z.string().max(40).nullable().optional(),
  coatingOptionId: z.string().max(40).nullable().optional(),
  name: z.string().trim().max(80).optional(),
});

const MAX_SAVED = 30;

export async function saveConfigurationAction(input: z.input<typeof saveSchema>): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("Please sign in to save lens configurations.");
    const parsed = saveSchema.safeParse(input);
    if (!parsed.success) return fail("Invalid configuration.");
    const catalog = await getActiveCatalog();
    const product = catalog.find((p) => p.id === parsed.data.productId);
    if (!product) return fail("This lens is no longer available.");
    const resolved = resolveSelection(toPricingProduct(product), parsed.data);

    const count = await db.savedConfiguration.count({ where: { userId: user.id } });
    if (count >= MAX_SAVED) return fail(`You can save up to ${MAX_SAVED} configurations. Remove some from your account first.`);

    const name = parsed.data.name || [product.name, resolved.index?.name, resolved.coating?.name].filter(Boolean).join(" · ");
    await db.savedConfiguration.create({
      data: {
        userId: user.id,
        name: name.slice(0, 120),
        productId: product.id,
        indexOptionId: resolved.index?.lensOptionId ?? null,
        coatingOptionId: resolved.coating?.lensOptionId ?? null,
      },
    });
    return ok(undefined, "Configuration saved to your account");
  } catch (error) {
    return toActionError(error);
  }
}
