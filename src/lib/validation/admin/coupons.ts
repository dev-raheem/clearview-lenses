import { z } from "zod";

export const couponSchema = z
  .object({
    code: z
      .string()
      .min(3, "Coupon codes must be at least 3 characters")
      .max(30, "Coupon codes must be 30 characters or fewer")
      .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, dashes or underscores only"),
    description: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .transform((v) => (v ? v : null)),
    discountType: z.enum(["PERCENT", "FIXED"]),
    discountValue: z.number({ error: "Enter a discount value" }).int("Enter a whole number"),
    minOrderValue: z.number({ error: "Enter a valid amount" }).int().min(0, "Cannot be negative").max(1_000_000_00),
    maxDiscount: z.number({ error: "Enter a valid amount" }).int().min(100, "Maximum discount must be at least ₹1").max(1_000_000_00).nullable(),
    startsAt: z.date({ error: "Enter a valid start date" }).nullable(),
    expiresAt: z.date({ error: "Enter a valid expiry date" }).nullable(),
    usageLimit: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(1, "Must be at least 1").max(1_000_000).nullable(),
    perUserLimit: z.number({ error: "Enter a whole number" }).int("Enter a whole number").min(1, "Must be at least 1").max(1000).nullable(),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.discountType === "PERCENT" && (v.discountValue < 1 || v.discountValue > 100)) {
      ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Percentage must be between 1 and 100" });
    }
    if (v.discountType === "FIXED" && (v.discountValue < 100 || v.discountValue > 1_000_000_00)) {
      ctx.addIssue({ code: "custom", path: ["discountValue"], message: "Enter an amount of at least ₹1" });
    }
    if (v.startsAt && v.expiresAt && v.expiresAt <= v.startsAt) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Expiry must be after the start date" });
    }
  });

export type CouponInput = z.infer<typeof couponSchema>;

const IST_OFFSET_MS = 5.5 * 3600 * 1000;

/** Parses a datetime-local value ("2026-12-10T14:30") entered in IST. "" → null, invalid → Invalid Date. */
export function parseIstDateTime(value: string): Date | null {
  const v = value.trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return new Date(NaN);
  return new Date(`${v}:00+05:30`);
}

/** Formats a Date as a datetime-local value in IST. */
export function toIstInput(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}
