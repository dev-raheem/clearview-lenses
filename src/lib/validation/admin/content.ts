import { z } from "zod";

const linkSchema = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || v.startsWith("/") || /^https:\/\//.test(v), { message: "Use a site path like /lenses or a full https:// URL" });

const optionalDate = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.date().nullable());

export const bannerSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(120),
    subtitle: z.string().trim().max(200).optional().nullable(),
    imageUrl: z.string().trim().max(500).optional().nullable(),
    linkUrl: linkSchema.optional().nullable(),
    linkLabel: z.string().trim().max(40).optional().nullable(),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(9999),
    startsAt: optionalDate,
    endsAt: optionalDate,
  })
  .superRefine((v, ctx) => {
    if (v.startsAt && v.endsAt && v.endsAt <= v.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End must be after start" });
    if (v.linkLabel && !v.linkUrl) ctx.addIssue({ code: "custom", path: ["linkUrl"], message: "Add a link for the button label" });
  });

export type BannerInput = z.infer<typeof bannerSchema>;

/** Slugs the storefront links to directly. Deleting or renaming them breaks footer / legal links. */
export const RESERVED_PAGE_SLUGS = ["about", "privacy-policy", "terms-and-conditions", "return-policy", "shipping-policy"] as const;

export const pageSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug is too short")
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only"),
  title: z.string().trim().min(2, "Enter a title").max(140),
  body: z.string().trim().min(1, "Write some content").max(50_000),
  seoTitle: z.string().trim().max(70).optional().nullable(),
  seoDescription: z.string().trim().max(170).optional().nullable(),
  isPublished: z.boolean(),
});

export type PageInput = z.infer<typeof pageSchema>;
