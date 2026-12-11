import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { TAGS } from "./settings";

/**
 * Editable homepage content. Each block is validated with a schema; invalid or missing data
 * falls back to sensible defaults so the storefront never breaks because of a bad edit.
 */
export const contentSchemas = {
  announcement: z.object({
    items: z.array(z.string().max(60)).max(6),
    showTrackOrder: z.boolean(),
    showHelp: z.boolean(),
  }),
  hero: z.object({
    eyebrow: z.string().max(80),
    titleLine1: z.string().max(60),
    titleLine2: z.string().max(60),
    subtitle: z.string().max(200),
    primaryCtaLabel: z.string().max(40),
    primaryCtaHref: z.string().max(200),
    secondaryCtaLabel: z.string().max(40),
    secondaryCtaHref: z.string().max(200),
    imageUrl: z.string().max(500),
    imageAlt: z.string().max(160),
    trustPoints: z.array(z.string().max(50)).max(4),
  }),
  brandCards: z.object({
    title: z.string().max(80),
    subtitle: z.string().max(200),
    cards: z
      .array(
        z.object({
          title: z.string().max(40),
          eyebrow: z.string().max(60),
          line1: z.string().max(80),
          line2: z.string().max(80),
          imageUrl: z.string().max(500),
          href: z.string().max(200),
        }),
      )
      .max(4),
  }),
  lensFinder: z.object({ title: z.string().max(80), subtitle: z.string().max(200) }),
  howItWorks: z.object({
    title: z.string().max(80),
    subtitle: z.string().max(200),
    steps: z.array(z.object({ title: z.string().max(60), description: z.string().max(200) })).max(6),
  }),
  whyChooseUs: z.object({
    title: z.string().max(80),
    subtitle: z.string().max(200),
    features: z.array(z.object({ title: z.string().max(60), description: z.string().max(200) })).max(6),
  }),
  categories: z.object({
    title: z.string().max(80),
    subtitle: z.string().max(200),
    categorySlugs: z.array(z.string()).max(8),
  }),
} as const;

export type ContentKey = keyof typeof contentSchemas;
export type ContentData<K extends ContentKey> = z.infer<(typeof contentSchemas)[K]>;

export const CONTENT_DEFAULTS: { [K in ContentKey]: ContentData<K> } = {
  announcement: {
    items: ["Serving only: Lucknow", "100% original lenses", "Expert verification", "Fast local delivery"],
    showTrackOrder: true,
    showHelp: true,
  },
  hero: {
    eyebrow: "Premium prescription lenses · Lucknow",
    titleLine1: "Your prescription.",
    titleLine2: "The right lens.",
    subtitle: "Premium prescription lenses delivered & fitted in Lucknow.",
    primaryCtaLabel: "Shop power lenses",
    primaryCtaHref: "/lenses",
    secondaryCtaLabel: "Upload prescription",
    secondaryCtaHref: "/upload-prescription",
    imageUrl: "/images/photos/hero-glasses.jpg",
    imageAlt: "Three pairs of glasses with fine metal frames against a dark background",
    trustPoints: ["100% original lenses", "Expert power verification", "Fast delivery in Lucknow", "1 year warranty"],
  },
  brandCards: {
    title: "Choose your lens",
    subtitle: "From dependable everyday lenses to world-leading German and French optics.",
    cards: [
      { title: "Our Lenses", eyebrow: "Affordable | Reliable", line1: "Perfect for everyday use.", line2: "", imageUrl: "/images/brand-clearview.svg", href: "/brands/clearview" },
      { title: "ZEISS Lenses", eyebrow: "German technology", line1: "Precision. Clarity. Confidence.", line2: "", imageUrl: "/images/brand-zeiss.svg", href: "/brands/zeiss" },
      { title: "Essilor Lenses", eyebrow: "Advanced lens technology", line1: "For better & sharper vision.", line2: "", imageUrl: "/images/brand-essilor.svg", href: "/brands/essilor" },
    ],
  },
  lensFinder: {
    title: "Find your perfect lens",
    subtitle: "Answer five quick questions and we'll recommend the right lens for your prescription and lifestyle.",
  },
  howItWorks: {
    title: "How it works",
    subtitle: "Precision lenses, without the hassle.",
    steps: [
      { title: "Select your lens", description: "Choose a lens type, brand, thickness and coating – or let our finder guide you." },
      { title: "Upload / enter prescription", description: "Upload a photo or PDF of your prescription, or type in your power." },
      { title: "We verify your power", description: "A qualified optician checks every prescription before your lenses are made." },
      { title: "Lens fitting & delivery", description: "Your lenses are fitted and delivered to your door anywhere in Lucknow." },
    ],
  },
  whyChooseUs: {
    title: "Why choose us",
    subtitle: "A local optical partner you can trust.",
    features: [
      { title: "Local service", description: "Based in Lucknow – real people, real stores, real accountability." },
      { title: "Expert verification", description: "Every prescription is reviewed by an optician before production." },
      { title: "Fast delivery & fitting", description: "Quick turnaround with professional fitting into your frame." },
      { title: "Personal WhatsApp support", description: "Talk to our team directly on WhatsApp before and after you order." },
    ],
  },
  categories: {
    title: "Popular lens categories",
    subtitle: "Lenses engineered for the way you see.",
    categorySlugs: ["single-vision", "progressive", "office-digital", "blue-protection", "photochromic"],
  },
};

export async function getContent<K extends ContentKey>(key: K): Promise<ContentData<K>> {
  "use cache";
  cacheTag(TAGS.content);
  cacheLife("hours");
  const row = await db.contentBlock.findUnique({ where: { key } });
  if (!row) return CONTENT_DEFAULTS[key];
  const parsed = contentSchemas[key].safeParse(row.data);
  return (parsed.success ? parsed.data : CONTENT_DEFAULTS[key]) as ContentData<K>;
}

export async function getActiveBanners() {
  "use cache";
  cacheTag(TAGS.content);
  cacheLife("minutes");
  const now = new Date();
  return db.banner.findMany({
    where: {
      isActive: true,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { sortOrder: "asc" },
  });
}

export async function getPublishedPage(slug: string) {
  "use cache";
  cacheTag(TAGS.pages);
  cacheLife("hours");
  return db.page.findFirst({ where: { slug, isPublished: true } });
}

export async function getPublishedPageSlugs() {
  "use cache";
  cacheTag(TAGS.pages);
  cacheLife("hours");
  return db.page.findMany({ where: { isPublished: true }, select: { slug: true, updatedAt: true }, orderBy: { slug: "asc" } });
}
