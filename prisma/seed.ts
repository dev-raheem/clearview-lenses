/**
 * Reference-data bootstrap. Safe to run in any environment and idempotent (upserts by slug/code).
 * It creates store settings, brands, categories, lens options, pricing rules and a starter catalogue
 * that the business owner then edits from the admin dashboard. Prices are starting points only.
 *
 * Demo customers/orders live in scripts/seed-demo.ts (development only).
 */
import { config } from "dotenv";
config({ path: process.env.DOTENV_CONFIG_PATH ?? ".env.local", quiet: true });
config({ quiet: true });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { pgPoolConfig } from "../src/lib/db-config";
import type { LensType } from "../src/generated/prisma/enums";

const db = new PrismaClient({ adapter: new PrismaPg(pgPoolConfig()) });
const r = (rupees: number) => rupees * 100;

/**
 * In production the seed creates structure only. Contact details, guarantees (warranty, returns),
 * trust badges, coupons and the About/legal page drafts must be entered or switched on by the owner
 * in the admin panel, so the live site never shows a claim the business has not confirmed.
 */
const isLocalDatabase = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "");
/** Production-safe unless explicitly told otherwise: any non-local database counts as production. */
const isProd =
  process.env.SEED_MODE === "production" || (process.env.SEED_MODE !== "demo" && (process.env.NODE_ENV === "production" || !isLocalDatabase));

async function settings() {
  await db.storeSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      businessName: "ClearView Lenses",
      tagline: "See Better. Live Better.",
      // Store phone / WhatsApp provided by the owner. Email and address are demo values until set in Admin › Settings.
      phone: "+91 87360 50027",
      whatsappNumber: "918736050027",
      email: isProd ? "" : "hello@clearviewlenses.example",
      address: isProd ? "" : "Hazratganj, Lucknow, Uttar Pradesh 226001",
      serviceLocations: ["Lucknow"],
      serviceablePincodePrefixes: ["226", "227"],
      taxRate: 5,
      pricesIncludeTax: true,
      shippingFee: r(99),
      freeShippingThreshold: r(1999),
      codEnabled: true,
      codMaxOrderValue: r(25000),
      onlinePaymentEnabled: true,
      warrantyMonths: isProd ? null : 12,
      warrantyInfo: isProd
        ? ""
        : "Lenses are covered for 12 months against manufacturing defects such as coating peeling or delamination. Scratches, accidental damage and changes in prescription are not covered.",
      returnPolicy: isProd
        ? ""
        : "Prescription lenses are made to order for you. If your lenses have a manufacturing defect, or do not match your verified prescription, contact us within 7 days of delivery and we will remake or replace them free of charge.",
      prescriptionRetentionDays: 730,
      footerAbout:
        "ClearView Lenses is a Lucknow optical lens studio offering genuine single vision, progressive and specialty lenses from leading brands – verified by experts and fitted with care.",
      socialLinks: { instagram: "", facebook: "", youtube: "", x: "" },
      trustBadges: [
        { key: "original", title: "100% Original Lenses", subtitle: "Sourced from authorised distributors", enabled: !isProd },
        { key: "secure", title: "Secure Checkout", subtitle: "Payments processed by Razorpay", enabled: !isProd },
        { key: "returns", title: "Easy Returns", subtitle: "Remake if lenses are defective", enabled: !isProd },
        { key: "customers", title: "Happy Customers", subtitle: "Personal care across Lucknow", enabled: !isProd },
      ],
    },
  });
}

async function brands() {
  const data = [
    { slug: "clearview", name: "ClearView", tagline: "Affordable | Reliable", description: "Our own range of precision lenses – dependable optics for everyday life at honest prices.", imageUrl: "/images/brand-clearview.svg", sortOrder: 1 },
    { slug: "zeiss", name: "ZEISS", tagline: "German technology", description: "Precision. Clarity. Confidence. Lenses engineered with German optical expertise.", imageUrl: "/images/brand-zeiss.svg", sortOrder: 2 },
    { slug: "essilor", name: "Essilor", tagline: "Advanced lens technology", description: "For better & sharper vision – advanced lens designs from one of the world's leading lens makers.", imageUrl: "/images/brand-essilor.svg", sortOrder: 3 },
  ];
  const out: Record<string, string> = {};
  for (const b of data) {
    const row = await db.brand.upsert({ where: { slug: b.slug }, update: {}, create: b });
    out[b.slug] = row.id;
  }
  return out;
}

async function categories() {
  const data = [
    { slug: "single-vision", name: "Single Vision Lenses", description: "One clear power across the whole lens – for distance or reading.", imageUrl: "/images/photos/reading-glasses.jpg", sortOrder: 1 },
    { slug: "progressive", name: "Progressive Lenses", description: "Seamless vision from far to near in one lens – no visible line.", imageUrl: "/images/photos/reading-lenses.jpg", sortOrder: 2 },
    { slug: "office-digital", name: "Office / Digital Lenses", description: "Relaxed vision for screens, meetings and indoor working distances.", imageUrl: "/images/photos/office-desk.jpg", sortOrder: 3 },
    { slug: "blue-protection", name: "Blue Protection Lenses", description: "Filters part of the blue-violet light emitted by screens and LEDs.", imageUrl: "/images/photos/screen-glow.jpg", sortOrder: 4 },
    { slug: "photochromic", name: "Photochromic Lenses", description: "Clear indoors, darkens automatically in sunlight.", imageUrl: "/images/photos/sunlight.jpg", sortOrder: 5 },
    { slug: "premium", name: "Premium Lenses", description: "Our finest lens designs with the most advanced coatings.", imageUrl: "/images/photos/minimal-frames.jpg", sortOrder: 6 },
  ];
  const out: Record<string, string> = {};
  for (const c of data) {
    const row = await db.category.upsert({ where: { slug: c.slug }, update: {}, create: c });
    out[c.slug] = row.id;
  }
  return out;
}

async function lensOptions() {
  const data = [
    { kind: "INDEX" as const, code: "1.50", name: "1.50 Standard", description: "Standard thickness – ideal for low powers.", indexValue: 1.5, defaultPriceDelta: 0, sortOrder: 1 },
    { kind: "INDEX" as const, code: "1.60", name: "1.60 Thin", description: "Around 20% thinner than standard.", indexValue: 1.6, defaultPriceDelta: r(800), sortOrder: 2 },
    { kind: "INDEX" as const, code: "1.67", name: "1.67 Extra Thin", description: "Around 30% thinner – recommended above ±4.00.", indexValue: 1.67, defaultPriceDelta: r(1800), sortOrder: 3 },
    { kind: "INDEX" as const, code: "1.74", name: "1.74 Ultra Thin", description: "Our thinnest lens – for high powers above ±6.00.", indexValue: 1.74, defaultPriceDelta: r(3500), sortOrder: 4 },
    { kind: "COATING" as const, code: "BASIC_AR", name: "Basic AR", description: "Anti-reflective coating that reduces glare.", defaultPriceDelta: 0, sortOrder: 1 },
    { kind: "COATING" as const, code: "BLUE", name: "Blue Protection", description: "Anti-reflective coating that filters part of blue-violet light.", defaultPriceDelta: r(600), sortOrder: 2 },
    { kind: "COATING" as const, code: "PREMIUM_AR", name: "Premium AR", description: "Premium multi-layer coating – scratch, smudge, dust and water resistant.", defaultPriceDelta: r(1200), sortOrder: 3 },
    { kind: "COATING" as const, code: "PHOTO", name: "Photochromic", description: "Clear indoors and darkens outdoors in UV light.", defaultPriceDelta: r(2500), sortOrder: 4 },
  ];
  const out: Record<string, string> = {};
  for (const o of data) {
    const row = await db.lensOption.upsert({ where: { kind_code: { kind: o.kind, code: o.code } }, update: {}, create: o });
    out[o.code] = row.id;
  }
  return out;
}

type ProductSeed = {
  slug: string;
  sku: string;
  name: string;
  brand: string;
  lensType: LensType;
  categories: string[];
  price: number;
  sale?: number;
  short: string;
  description: string;
  features: string[];
  image: string;
  indices: [string, number | null][];
  coatings: [string, number | null][];
  featured?: boolean;
  minSph?: number;
  maxSph?: number;
  maxCyl?: number;
};

/** Placeholder photos (Unsplash License) – replace with real product photos in Admin › Products. */
const PRODUCT_PHOTOS: Record<string, string> = {
  "clearview-single-vision": "/images/photos/reading-glasses.jpg",
  "clearview-blue-protect": "/images/photos/screen-glow.jpg",
  "clearview-photochromic": "/images/photos/sunlight.jpg",
  "clearview-progressive": "/images/photos/reading-lenses.jpg",
  "clearview-office-digital": "/images/photos/office-desk.jpg",
  "zeiss-single-vision": "/images/photos/tortoise-frames.jpg",
  "zeiss-progressive": "/images/photos/minimal-frames.jpg",
  "zeiss-office-digital": "/images/photos/office-desk.jpg",
  "zeiss-blue-protection": "/images/photos/screen-glow.jpg",
  "essilor-single-vision": "/images/photos/frames-rack.jpg",
  "essilor-progressive": "/images/photos/hero-glasses.jpg",
  "essilor-photochromic": "/images/photos/sky-sunglasses.jpg",
};

const PRODUCTS: ProductSeed[] = [
  {
    slug: "clearview-single-vision", sku: "CV-SV-150", name: "ClearView Single Vision Lens", brand: "clearview", lensType: "SINGLE_VISION",
    categories: ["single-vision"], price: 1499, short: "Crisp everyday vision for distance or reading.",
    description: "Precision-surfaced single vision lenses with an anti-reflective coating as standard. A reliable choice for everyday wear, with thin and ultra-thin index options for higher powers.",
    features: ["Anti-reflective coating included", "UV protection", "Available up to 1.74 ultra thin"], image: "/images/cat-single-vision.svg",
    indices: [["1.50", null], ["1.60", null], ["1.67", null], ["1.74", null]], coatings: [["BASIC_AR", null], ["BLUE", null], ["PREMIUM_AR", null], ["PHOTO", null]], featured: true,
  },
  {
    slug: "clearview-blue-protect", sku: "CV-BP-156", name: "ClearView Blue Protect Lens", brand: "clearview", lensType: "SINGLE_VISION",
    categories: ["single-vision", "blue-protection"], price: 1999, sale: 1799, short: "Comfortable screen time with blue-violet filtering.",
    description: "Single vision lenses with a blue-protection anti-reflective coating that filters part of the blue-violet light emitted by phones, laptops and LED lighting.",
    features: ["Blue-violet filtering coating", "Reduced glare", "Ideal for students and professionals"], image: "/images/cat-blue.svg",
    indices: [["1.50", null], ["1.60", null], ["1.67", null]], coatings: [["BLUE", 0]],
  },
  {
    slug: "clearview-photochromic", sku: "CV-PH-156", name: "ClearView Photochromic Lens", brand: "clearview", lensType: "SINGLE_VISION",
    categories: ["single-vision", "photochromic"], price: 2999, short: "Clear indoors, tinted outdoors – automatically.",
    description: "Light-reactive lenses that darken in sunlight and return to clear indoors, so one pair of glasses works all day.",
    features: ["Darkens in UV light", "UV protection", "Anti-reflective coating"], image: "/images/cat-photochromic.svg",
    indices: [["1.50", null], ["1.60", null]], coatings: [["PHOTO", 0]],
  },
  {
    slug: "clearview-progressive", sku: "CV-PG-150", name: "ClearView Progressive Lens", brand: "clearview", lensType: "PROGRESSIVE",
    categories: ["progressive"], price: 4999, short: "Far, intermediate and near vision in one lens.",
    description: "Free-form progressive lenses with smooth transitions between distance, computer and reading zones – no visible line.",
    features: ["Free-form design", "Wide reading zone", "Anti-reflective coating included"], image: "/images/cat-progressive.svg",
    indices: [["1.50", null], ["1.60", null], ["1.67", null]], coatings: [["BASIC_AR", null], ["BLUE", null], ["PREMIUM_AR", null], ["PHOTO", null]], featured: true,
  },
  {
    slug: "clearview-office-digital", sku: "CV-OD-150", name: "ClearView Office / Digital Lens", brand: "clearview", lensType: "OFFICE_DIGITAL",
    categories: ["office-digital", "blue-protection"], price: 2999, short: "Relaxed vision for desk and screen distances.",
    description: "Occupational lenses optimised for the 40 cm – 2 m range: monitor, keyboard and meeting table, with a blue-protection coating option.",
    features: ["Optimised for screen distance", "Wider intermediate zone than progressives", "Reduces eye strain"], image: "/images/cat-office.svg",
    indices: [["1.50", null], ["1.60", null]], coatings: [["BASIC_AR", null], ["BLUE", null]],
  },
  {
    slug: "zeiss-single-vision", sku: "ZS-SV-150", name: "ZEISS Single Vision Lens", brand: "zeiss", lensType: "SINGLE_VISION",
    categories: ["single-vision", "premium"], price: 6490, short: "German precision for sharp, natural vision.",
    description: "ZEISS single vision lenses designed for natural, sharp vision across the lens, paired with ZEISS coating technology.",
    features: ["Genuine ZEISS lens", "Natural, sharp vision across the lens", "Premium coatings available"], image: "/images/brand-zeiss.svg",
    indices: [["1.50", 0], ["1.60", r(1500)], ["1.67", r(3500)], ["1.74", r(6500)]], coatings: [["BASIC_AR", 0], ["BLUE", r(1500)], ["PREMIUM_AR", r(2500)], ["PHOTO", r(4500)]], featured: true,
  },
  {
    slug: "zeiss-progressive", sku: "ZS-PG-150", name: "ZEISS Progressive Lens", brand: "zeiss", lensType: "PROGRESSIVE",
    categories: ["progressive", "premium"], price: 18990, short: "Effortless transitions from near to far.",
    description: "ZEISS progressive lenses with individualised zone design for comfortable vision at every distance.",
    features: ["Genuine ZEISS lens", "Smooth zone transitions", "Professional fitting included"], image: "/images/cat-progressive.svg",
    indices: [["1.50", 0], ["1.60", r(2500)], ["1.67", r(5000)], ["1.74", r(9000)]], coatings: [["BASIC_AR", 0], ["BLUE", r(2000)], ["PREMIUM_AR", r(3000)], ["PHOTO", r(6000)]], featured: true,
  },
  {
    slug: "zeiss-office-digital", sku: "ZS-OD-150", name: "ZEISS Office / Digital Lens", brand: "zeiss", lensType: "OFFICE_DIGITAL",
    categories: ["office-digital", "premium"], price: 11990, short: "Built for long hours at the desk.",
    description: "ZEISS occupational lenses for clear, relaxed vision at computer and near working distances.",
    features: ["Genuine ZEISS lens", "Intermediate & near optimised", "Blue protection available"], image: "/images/cat-office.svg",
    indices: [["1.50", 0], ["1.60", r(2000)], ["1.67", r(4000)]], coatings: [["BASIC_AR", 0], ["BLUE", r(1500)], ["PREMIUM_AR", r(2500)]],
  },
  {
    slug: "zeiss-blue-protection", sku: "ZS-BP-160", name: "ZEISS Blue Protection Lens", brand: "zeiss", lensType: "SINGLE_VISION",
    categories: ["single-vision", "blue-protection", "premium"], price: 8490, short: "ZEISS clarity with blue-violet filtering.",
    description: "ZEISS single vision lenses with a coating that filters part of the blue-violet light from digital devices.",
    features: ["Genuine ZEISS lens", "Blue-violet filtering", "Reduced reflections"], image: "/images/cat-blue.svg",
    indices: [["1.50", 0], ["1.60", r(1500)], ["1.67", r(3500)]], coatings: [["BLUE", 0]],
  },
  {
    slug: "essilor-single-vision", sku: "ES-SV-150", name: "Essilor Single Vision Lens", brand: "essilor", lensType: "SINGLE_VISION",
    categories: ["single-vision", "premium"], price: 4990, short: "Sharper vision with advanced lens technology.",
    description: "Essilor single vision lenses with advanced surfacing for crisp, comfortable vision throughout the day.",
    features: ["Genuine Essilor lens", "Premium coatings available", "UV protection"], image: "/images/brand-essilor.svg",
    indices: [["1.50", 0], ["1.60", r(1200)], ["1.67", r(3000)], ["1.74", r(5500)]], coatings: [["BASIC_AR", 0], ["BLUE", r(1200)], ["PREMIUM_AR", r(2000)], ["PHOTO", r(4000)]], featured: true,
  },
  {
    slug: "essilor-progressive", sku: "ES-PG-150", name: "Essilor Progressive Lens", brand: "essilor", lensType: "PROGRESSIVE",
    categories: ["progressive", "premium"], price: 15990, short: "Natural vision at every distance.",
    description: "Essilor progressive lenses designed for fast adaptation and smooth transitions between near, intermediate and far vision.",
    features: ["Genuine Essilor lens", "Fast adaptation design", "Professional fitting included"], image: "/images/cat-progressive.svg",
    indices: [["1.50", 0], ["1.60", r(2000)], ["1.67", r(4500)], ["1.74", r(8000)]], coatings: [["BASIC_AR", 0], ["BLUE", r(1800)], ["PREMIUM_AR", r(2800)], ["PHOTO", r(5500)]],
  },
  {
    slug: "essilor-photochromic", sku: "ES-PH-150", name: "Essilor Photochromic Lens", brand: "essilor", lensType: "SINGLE_VISION",
    categories: ["single-vision", "photochromic", "premium"], price: 8990, short: "Adapts to light, indoors and out.",
    description: "Essilor light-adaptive lenses that darken outdoors and fade back to clear indoors.",
    features: ["Genuine Essilor lens", "Light-adaptive tint", "100% UV blocking"], image: "/images/cat-photochromic.svg",
    indices: [["1.50", 0], ["1.60", r(1500)], ["1.67", r(3500)]], coatings: [["PHOTO", 0]],
  },
];

async function products(brandIds: Record<string, string>, categoryIds: Record<string, string>, optionIds: Record<string, string>) {
  let sort = 0;
  for (const p of PRODUCTS) {
    sort++;
    const exists = await db.product.findUnique({ where: { slug: p.slug } });
    if (exists) continue;
    const defaultIndex = p.indices[0]?.[0];
    const defaultCoating = p.coatings[0]?.[0];
    await db.product.create({
      data: {
        slug: p.slug,
        sku: p.sku,
        name: p.name,
        brandId: brandIds[p.brand]!,
        lensType: p.lensType,
        shortDescription: p.short,
        description: p.description,
        features: p.features,
        regularPrice: r(p.price),
        salePrice: p.sale ? r(p.sale) : null,
        isFeatured: p.featured ?? false,
        // Sample prices: in production products start hidden until the owner reviews and activates them.
        isActive: !isProd,
        sortOrder: sort,
        minSph: p.minSph ?? -12,
        maxSph: p.maxSph ?? 8,
        maxCyl: p.maxCyl ?? 4,
        seoTitle: `${p.name} | Buy Online in Lucknow`,
        seoDescription: `${p.short} Order ${p.name} online with expert prescription verification and fast delivery in Lucknow.`,
        categories: { connect: p.categories.map((slug) => ({ id: categoryIds[slug]! })) },
        // Placeholder stock photo first (see public/images/photos/CREDITS.md), then our lens artwork.
        images: {
          create: [
            ...(PRODUCT_PHOTOS[p.slug] ? [{ url: PRODUCT_PHOTOS[p.slug]!, alt: p.name, sortOrder: 0 }] : []),
            { url: p.image, alt: `${p.name} – lens illustration`, sortOrder: 1 },
          ],
        },
        lensOptions: {
          create: [
            ...p.indices.map(([code, delta]) => ({ lensOptionId: optionIds[code]!, priceDelta: delta, isDefault: code === defaultIndex })),
            ...p.coatings.map(([code, delta]) => ({ lensOptionId: optionIds[code]!, priceDelta: delta, isDefault: code === defaultCoating })),
          ],
        },
      },
    });
  }
}

async function pricingRules(optionIds: Record<string, string>) {
  if ((await db.pricingRule.count()) > 0) return;
  await db.pricingRule.createMany({
    data: [
      { name: "High power surcharge (±6.00 and above)", description: "Extra surfacing for high spherical powers.", minAbsSph: 6, adjustmentType: "FIXED", adjustmentValue: r(1000), priority: 10 },
      { name: "High cylinder surcharge (±3.00 and above)", description: "Additional processing for high astigmatism.", minAbsCyl: 3, adjustmentType: "FIXED", adjustmentValue: r(800), priority: 9 },
      { name: "Very high power – price confirmation", description: "Powers of ±10.00 and above are quoted individually after verification.", minAbsSph: 10, requiresQuote: true, adjustmentType: "FIXED", adjustmentValue: 0, priority: 100 },
      { name: "Progressive ultra-thin processing", description: "Free-form processing for 1.74 progressive lenses.", lensType: "PROGRESSIVE", lensOptionId: optionIds["1.74"], adjustmentType: "PERCENT", adjustmentValue: 10, priority: 5 },
    ],
  });
}

async function coupons() {
  if (isProd) return; // demo offers only – create real coupons in Admin › Coupons
  const data = [
    { code: "WELCOME10", description: "10% off your first order (up to ₹500)", discountType: "PERCENT" as const, discountValue: 10, minOrderValue: r(1000), maxDiscount: r(500), perUserLimit: 1 },
    { code: "FLAT500", description: "₹500 off orders above ₹5,000", discountType: "FIXED" as const, discountValue: r(500), minOrderValue: r(5000), perUserLimit: 3 },
  ];
  for (const c of data) await db.coupon.upsert({ where: { code: c.code }, update: {}, create: c });
}

const PAGES = [
  {
    slug: "about",
    title: "About ClearView Lenses",
    body: `## Our story
ClearView Lenses was founded in Lucknow with a simple idea: buying prescription lenses should be as clear as the vision they give you.

We combine genuine lenses from ZEISS, Essilor and our own ClearView range with careful, human verification of every prescription.

## What makes us different
- **Expert verification** – a qualified optician checks every prescription before your lenses are made.
- **Genuine lenses** – sourced from authorised distributors.
- **Local service** – fitting and delivery across Lucknow, with real people on WhatsApp.

## Visit or contact us
Reach us on WhatsApp or by phone – we are happy to help you choose the right lens.`,
  },
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    body: `## Information we collect
We collect the details you give us to create an account, place orders and provide your lenses: name, contact details, delivery address, order history and your optical prescription.

## Your prescription
Prescriptions are health information. We store them in private, access-controlled storage, never in public locations. Only staff who verify prescriptions can open them, and every access is logged. We use your prescription only to verify and manufacture your lenses.

We keep prescriptions for the retention period shown in your account (by default two years) so we can remake or reorder your lenses; after that, files and power values are deleted automatically. You can delete prescriptions that are not linked to an order at any time from your account.

## Payments
Online payments are processed by Razorpay. We never see or store your card details.

## Sharing
We do not sell your data. We share only what is necessary with service providers who help us run the store (payment processing, email delivery, courier partners).

## Your rights
You can access, correct or delete your personal data from your account or by contacting us.

## Contact
For privacy questions, contact us using the details on our Help page.`,
  },
  {
    slug: "terms-and-conditions",
    title: "Terms & Conditions",
    body: `## Using our store
By placing an order you confirm that the prescription you provide was issued by a qualified eye-care professional and is current.

## Prescription verification
We verify prescriptions before production. We may contact you if something needs clarification, and we will not produce lenses until a prescription is verified. We do not provide medical advice; please consult an eye-care professional about your eye health.

## Prices
Prices are in Indian Rupees and include GST unless stated otherwise. Some high or complex prescriptions require a price confirmation before ordering.

## Delivery
We currently deliver only within our listed service locations.

## Cancellations
Orders can be cancelled free of charge before lens production starts.`,
  },
  {
    slug: "return-policy",
    title: "Return & Remake Policy",
    body: `## Made for you
Prescription lenses are custom-made, so we cannot accept returns for change of mind.

## Remakes
If your lenses have a manufacturing defect, or do not match your verified prescription, contact us within 7 days of delivery. We will inspect them and remake or replace them free of charge.

## Refunds
If we are unable to remake your lenses, we will refund the lens price to your original payment method within 7 working days.`,
  },
  {
    slug: "shipping-policy",
    title: "Delivery & Fitting",
    body: `## Where we deliver
We currently serve Lucknow. Enter your PIN code at checkout to confirm we deliver to you.

## How long it takes
Stock single vision lenses are usually ready in 2–4 working days after prescription verification. Progressive and specialty lenses may take 5–8 working days.

## Fitting
Send or hand over your frame and we will fit your new lenses professionally, or choose doorstep pickup where available.`,
  },
];

async function pages() {
  // Production: pages start as unpublished drafts for the owner (and their lawyer) to review.
  for (const p of PAGES) await db.page.upsert({ where: { slug: p.slug }, update: {}, create: { ...p, isPublished: !isProd } });
}

async function main() {
  await settings();
  const brandIds = await brands();
  const categoryIds = await categories();
  const optionIds = await lensOptions();
  await products(brandIds, categoryIds, optionIds);
  await pricingRules(optionIds);
  await coupons();
  await pages();
  console.log(`✓ Reference data seeded (${isProd ? "production-safe: products hidden, claims and contact details empty, pages unpublished, no coupons" : "development: sample content enabled"})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
