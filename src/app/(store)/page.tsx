import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BadgeCheck,
  CircleCheck,
  FileText,
  Glasses,
  HandCoins,
  Headset,
  MapPin,
  MessageCircle,
  PackageCheck,
  ScanEye,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  SlidersHorizontal,
  Truck,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { getContent, getActiveBanners } from "@/lib/services/content";
import { getSettings } from "@/lib/services/settings";
import { getActiveCatalog, getCategories, getHomepageReviews } from "@/lib/services/catalog";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { ProductCard, Stars } from "@/components/store/product-card";
import { formatDate } from "@/lib/utils";
import { DrawLine, Reveal, Stagger, StaggerItem } from "@/components/shared/reveal";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return {
    title: {
      absolute: `${s.businessName} – Premium Prescription Lenses in ${s.serviceLocations[0] ?? "Lucknow"} | ${s.tagline}`,
    },
    description: `Buy genuine single vision, progressive and office lenses from ZEISS, Essilor and ${s.businessName}. Expert prescription verification and fast delivery in ${s.serviceLocations.join(", ")}.`,
    alternates: { canonical: "/" },
  };
}

const BADGE_ICONS: Record<string, LucideIcon> = {
  original: BadgeCheck,
  secure: ShieldCheck,
  returns: PackageCheck,
  customers: Smile,
  delivery: Truck,
  warranty: ShieldCheck,
  verification: Stethoscope,
};
const STEP_ICONS = [Glasses, Upload, Stethoscope, Truck, PackageCheck, Sparkles];
const WHY_ICONS = [MapPin, ScanEye, Truck, Headset, HandCoins, BadgeCheck];

// ───────────── A. Hero ─────────────
async function Hero() {
  const hero = await getContent("hero");
  return (
    <section className="relative overflow-hidden bg-ink text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_80%_40%,rgba(216,180,90,0.16),transparent_70%),radial-gradient(40%_60%_at_0%_100%,rgba(255,255,255,0.05),transparent_70%)]"
      />
      <div aria-hidden className="pointer-events-none absolute -left-40 top-1/3 size-[480px] animate-spin-slow rounded-full border border-dashed border-gold/10" />
      <div className="container-page relative grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:py-20">
        <div>
          <p className="eyebrow flex animate-fade-up items-center gap-3 text-gold">
            <span className="h-px w-8 bg-gold" /> {hero.eyebrow}
          </p>
          <h1 className="mt-6 animate-fade-up text-[40px] font-extrabold leading-[1.04] text-white [animation-delay:90ms] sm:text-6xl lg:text-[68px]">
            {hero.titleLine1}
            <br />
            <span className="bg-gradient-to-r from-gold via-gold-light to-gold bg-[length:200%_auto] bg-clip-text text-transparent">{hero.titleLine2}</span>
          </h1>
          <p className="mt-6 max-w-lg animate-fade-up text-base leading-relaxed text-white/70 [animation-delay:180ms] sm:text-lg">{hero.subtitle}</p>
          <div className="mt-8 flex animate-fade-up flex-col gap-3 [animation-delay:270ms] sm:flex-row">
            <Button asChild variant="gold" size="lg" className="shine-loop">
              <Link href={hero.primaryCtaHref}>
                {hero.primaryCtaLabel} <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline-light" size="lg">
              <Link href={hero.secondaryCtaHref}>
                <Upload /> {hero.secondaryCtaLabel}
              </Link>
            </Button>
          </div>
          {hero.trustPoints.length > 0 && (
            <ul className="mt-10 grid animate-fade-up grid-cols-2 gap-x-6 gap-y-3 border-t border-white/10 pt-6 [animation-delay:360ms] sm:grid-cols-4 lg:max-w-xl lg:grid-cols-2 xl:grid-cols-4">
              {hero.trustPoints.map((p) => (
                <li key={p} className="flex items-start gap-2 text-[13px] leading-snug text-white/75">
                  <CircleCheck className="mt-px size-4 shrink-0 text-gold" /> {p}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Photo composition: slow zoom, soft gold glow and two floating notes */}
        <div className="relative mx-auto w-full max-w-[540px] animate-fade-up [animation-delay:200ms] lg:max-w-none lg:pl-6">
          <div aria-hidden className="absolute -inset-4 animate-glow rounded-[40px] bg-gold/15 blur-3xl" />
          <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] border border-white/10 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] sm:aspect-[5/4] lg:aspect-[4/5]">
            <Image src={hero.imageUrl} alt={hero.imageAlt} fill preload fetchPriority="high" sizes="(min-width: 1024px) 45vw, 92vw" className="animate-ken-burns object-cover" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
          </div>
          <div className="absolute -left-2 bottom-6 flex animate-float items-center gap-3 rounded-2xl border border-white/10 bg-black/70 px-4 py-3 shadow-xl backdrop-blur-md sm:-left-6 sm:bottom-10">
            <span className="flex size-10 items-center justify-center rounded-full bg-gold/15 text-gold">
              <Stethoscope className="size-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-[13px] font-bold text-white">Optician-checked</span>
              <span className="block text-[11.5px] text-white/60">Every prescription verified</span>
            </span>
          </div>
          <div className="absolute -right-2 top-6 flex animate-float-slow items-center gap-3 rounded-2xl border border-white/10 bg-black/70 px-4 py-3 shadow-xl backdrop-blur-md [animation-delay:1.2s] sm:-right-5 sm:top-10">
            <span className="flex size-10 items-center justify-center rounded-full bg-gold/15 text-gold">
              <SlidersHorizontal className="size-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-[13px] font-bold text-white">Live pricing</span>
              <span className="block text-[11.5px] text-white/60">See the price as you choose</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

// ───────────── Lens-type ticker ─────────────
const TICKER = ["Single vision", "Progressive", "Office / digital", "Blue protection", "Photochromic", "Thin & ultra-thin index", "Anti-reflective coatings", "ZEISS", "Essilor", "ClearView"];

function Ticker() {
  const row = (
    <ul className="flex shrink-0 items-center gap-10 pr-10">
      {TICKER.map((t) => (
        <li key={t} className="flex items-center gap-10 whitespace-nowrap font-display text-sm font-semibold uppercase tracking-[0.2em] text-white/70">
          {t}
          <span className="size-1.5 rounded-full bg-gold" />
        </li>
      ))}
    </ul>
  );
  return (
    <div aria-hidden className="relative overflow-hidden border-y border-white/[0.06] bg-ink-2 py-4">
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused]">
        {row}
        {row}
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#1b1b1b] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#1b1b1b] to-transparent" />
    </div>
  );
}

// ───────────── B. Trust badges ─────────────
async function TrustBadges() {
  const settings = await getSettings();
  const badges = settings.trustBadges.filter((b) => b.enabled);
  if (badges.length === 0) return null;
  return (
    <section aria-label="Why shop with us" className="border-b border-line bg-cream">
      <Stagger as="ul" className="container-page grid grid-cols-2 divide-line py-2 md:grid-cols-4 md:divide-x">
        {badges.slice(0, 4).map((b) => {
          const Icon = BADGE_ICONS[b.key] ?? BadgeCheck;
          return (
            <StaggerItem as="li" key={b.key} className="group flex items-center gap-3 px-2 py-5 md:justify-center md:px-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-white text-gold-deep transition duration-500 group-hover:rotate-[360deg] group-hover:border-gold">
                <Icon className="size-5" />
              </span>
              <span>
                <span className="block font-display text-[13.5px] font-bold text-ink sm:text-sm">{b.title}</span>
                {b.subtitle && <span className="block text-[12px] leading-snug text-muted">{b.subtitle}</span>}
              </span>
            </StaggerItem>
          );
        })}
      </Stagger>
    </section>
  );
}

// ───────────── C. Brand cards ─────────────
async function BrandCards() {
  const content = await getContent("brandCards");
  if (content.cards.length === 0) return null;
  return (
    <section className="section-y bg-white" id="brands">
      <div className="container-page">
        <Reveal>
          <SectionHeading eyebrow="Our range" title={content.title} subtitle={content.subtitle} />
        </Reveal>
        <Stagger className="mt-12 grid gap-5 md:grid-cols-3">
          {content.cards.map((card, i) => (
            <StaggerItem key={card.title} className="flex">
              <Link
                href={card.href}
                className="group relative flex min-h-[380px] w-full flex-col justify-end overflow-hidden rounded-[var(--radius-xl)] bg-ink p-7 text-white shadow-soft transition duration-500 hover:-translate-y-1.5 hover:shadow-lift"
              >
                <Image src={card.imageUrl} alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className="object-cover transition duration-700 group-hover:scale-105" preload={i === 0} />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-transparent" />
                <div className="relative">
                  <p className="eyebrow text-gold">{card.eyebrow}</p>
                  <h3 className="mt-2 font-display text-2xl font-bold text-white">{card.title}</h3>
                  <p className="mt-2 text-sm text-white/70">{card.line1}</p>
                  {card.line2 && <p className="text-sm text-white/70">{card.line2}</p>}
                  <span className="mt-5 inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-gold">
                    Explore <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

// ───────────── D. Lens finder teaser ─────────────
async function LensFinderTeaser() {
  const content = await getContent("lensFinder");
  const options = [
    {
      type: "SINGLE_VISION",
      title: "Single vision",
      text: "One power for distance or reading",
      icon: Glasses,
    },
    {
      type: "PROGRESSIVE",
      title: "Progressive",
      text: "Far, intermediate & near in one lens",
      icon: ScanEye,
    },
    {
      type: "OFFICE_DIGITAL",
      title: "Office / digital",
      text: "Comfort for screens and desk work",
      icon: Sparkles,
    },
  ];
  return (
    <section className="relative overflow-hidden bg-ink-2 text-white">
      <Image src="/images/photos/reading-lenses.jpg" alt="" fill sizes="100vw" className="object-cover opacity-25" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#1b1b1b] via-[#1b1b1b]/90 to-[#1b1b1b]/60" />
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[520px] animate-spin-slow rounded-full border border-dashed border-gold/20" />
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-[360px] rounded-full border border-gold/10" />
      <div className="container-page relative grid gap-10 py-16 lg:grid-cols-[1fr_1.3fr] lg:items-center lg:py-20">
        <Reveal>
          <p className="eyebrow text-gold">Lens finder · 5 quick steps</p>
          <h2 className="mt-3 text-3xl font-bold text-white sm:text-4xl">{content.title}</h2>
          <p className="mt-4 max-w-md text-white/65">{content.subtitle}</p>
          <Button asChild variant="gold" size="lg" className="mt-8">
            <Link href="/lens-finder">
              Start the lens finder <ArrowRight />
            </Link>
          </Button>
        </Reveal>
        <div>
          <p className="mb-4 text-sm font-medium text-white/70">Step 1 – What do you need your lenses for?</p>
          <Stagger className="grid gap-3 sm:grid-cols-3">
            {options.map((o) => (
              <StaggerItem key={o.type} className="flex">
                <Link
                  href={`/lens-finder?type=${o.type}`}
                  className="group w-full rounded-[var(--radius-lg)] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm transition duration-300 hover:-translate-y-1 hover:border-gold/60 hover:bg-white/[0.08]"
                >
                  <o.icon className="size-7 text-gold transition duration-500 group-hover:scale-110" />
                  <p className="mt-4 font-display font-bold text-white">{o.title}</p>
                  <p className="mt-1 text-[13px] leading-snug text-white/55">{o.text}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-gold opacity-80 group-hover:opacity-100">
                    Select <ArrowRight className="size-3.5 transition group-hover:translate-x-1" />
                  </span>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
          <Link href="/lens-finder?type=NOT_SURE" className="mt-4 inline-flex items-center gap-2 text-sm text-white/60 underline-offset-4 hover:text-gold hover:underline">
            Not sure? Get expert help choosing <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ───────────── Promotional banners (admin managed) ─────────────
async function Banners() {
  const banners = await getActiveBanners();
  if (banners.length === 0) return null;
  return (
    <section aria-label="Offers" className="bg-white pt-16 sm:pt-20">
      <div className={`container-page grid gap-5 ${banners.length > 1 ? "md:grid-cols-2" : ""}`}>
        {banners.slice(0, 2).map((b) => {
          const inner = (
            <>
              {b.imageUrl && <Image src={b.imageUrl} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover opacity-60" />}
              <div className="relative">
                <p className="font-display text-xl font-bold text-white sm:text-2xl">{b.title}</p>
                {b.subtitle && <p className="mt-1 text-sm text-white/70">{b.subtitle}</p>}
                {b.linkUrl && (
                  <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-gold">
                    {b.linkLabel || "Shop now"} <ArrowRight className="size-4" />
                  </span>
                )}
              </div>
            </>
          );
          const cls = "relative flex min-h-40 items-end overflow-hidden rounded-[var(--radius-xl)] bg-gradient-to-br from-ink to-ink-3 p-7";
          return b.linkUrl ? (
            <Link key={b.id} href={b.linkUrl} className={cls}>
              {inner}
            </Link>
          ) : (
            <div key={b.id} className={cls}>
              {inner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ───────────── E. Featured lenses ─────────────
async function FeaturedLenses() {
  const catalog = await getActiveCatalog();
  const featured = [...catalog].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.sortOrder - b.sortOrder).slice(0, 8);
  if (featured.length === 0) return null;
  return (
    <section className="section-y bg-white">
      <div className="container-page">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="Bestsellers"
              title="Featured power lenses"
              subtitle="Prices shown are for a pair of lenses. Final price depends on the thickness and coating you choose."
            />
          </Reveal>
          <Button asChild variant="outline">
            <Link href="/lenses">
              View all lenses <ArrowRight />
            </Link>
          </Button>
        </div>
        <Stagger className="mt-10 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {featured.map((p) => (
            <StaggerItem key={p.id} className="flex">
              <ProductCard product={p} />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

// ───────────── F. How it works ─────────────
async function HowItWorks() {
  const content = await getContent("howItWorks");
  return (
    <section className="section-y bg-cream" id="how-it-works">
      <div className="container-page">
        <Reveal>
          <SectionHeading eyebrow="Simple & safe" title={content.title} subtitle={content.subtitle} />
        </Reveal>
        <Stagger as="ol" className="relative mt-14 grid gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          <DrawLine className="absolute left-[12.5%] right-[12.5%] top-8 hidden h-px bg-[repeating-linear-gradient(90deg,var(--color-gold)_0_6px,transparent_6px_12px)] lg:block" />
          {content.steps.map((step, i) => {
            const Icon = STEP_ICONS[i] ?? CircleCheck;
            return (
              <StaggerItem as="li" key={step.title} className="group relative text-center">
                <span className="relative mx-auto flex size-16 items-center justify-center rounded-full border border-gold/50 bg-white text-gold-deep shadow-soft transition duration-500 group-hover:-translate-y-1 group-hover:border-gold group-hover:shadow-gold">
                  <Icon className="size-7" />
                  <span className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-gold">{i + 1}</span>
                </span>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-60 text-sm leading-relaxed text-muted">{step.description}</p>
              </StaggerItem>
            );
          })}
        </Stagger>
        <div className="mt-12 text-center">
          <Button asChild variant="link">
            <Link href="/how-it-works">
              Learn more about our process <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

// ───────────── G. Popular categories ─────────────
async function PopularCategories() {
  const [content, categories] = await Promise.all([getContent("categories"), getCategories()]);
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const list = (content.categorySlugs.length ? content.categorySlugs.map((s) => bySlug.get(s)).filter((c) => !!c) : categories).slice(0, 8);
  if (list.length === 0) return null;
  return (
    <section className="section-y bg-white">
      <div className="container-page">
        <Reveal>
          <SectionHeading eyebrow="Shop by need" title={content.title} subtitle={content.subtitle} />
        </Reveal>
        <Stagger as="ul" className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((c) => (
            <StaggerItem as="li" key={c.id}>
              <Link
                href={`/categories/${c.slug}`}
                className="group block overflow-hidden rounded-[var(--radius-lg)] border border-line bg-white transition duration-300 hover:-translate-y-1 hover:border-gold/60 hover:shadow-lift"
              >
                <div className="relative aspect-square overflow-hidden bg-cream">
                  {c.imageUrl && (
                    <Image
                      src={c.imageUrl}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
                      className="object-cover transition duration-700 ease-[var(--ease-out-soft)] group-hover:scale-110"
                    />
                  )}
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" />
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3.5">
                  <span className="font-display text-[14px] font-bold leading-tight text-ink">{c.name}</span>
                  <ArrowRight className="size-4 shrink-0 text-gold-deep transition group-hover:translate-x-1" />
                </div>
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

// ───────────── H. Why choose us ─────────────
async function WhyChooseUs() {
  const [content, settings] = await Promise.all([getContent("whyChooseUs"), getSettings()]);
  return (
    <section className="section-y relative overflow-hidden bg-ink text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_70%_at_100%_0%,rgba(216,180,90,0.12),transparent_70%)]" />
      <div className="container-page relative grid gap-12 lg:grid-cols-[1fr_1.6fr] lg:items-start">
        <Reveal>
          <SectionHeading align="left" tone="dark" eyebrow={`${settings.businessName}`} title={content.title} subtitle={content.subtitle} />
          {settings.warrantyMonths ? (
            <p className="mt-8 inline-flex items-center gap-2 rounded-full border border-gold/40 px-4 py-2 text-sm text-gold-light">
              <ShieldCheck className="size-4" /> {settings.warrantyMonths}-month lens warranty
            </p>
          ) : null}
          <div className="relative mt-10 hidden h-64 sm:block lg:h-72">
            <div className="absolute inset-y-0 left-0 w-[62%] overflow-hidden rounded-[var(--radius-xl)] border border-white/10">
              <Image
                src="/images/photos/frames-wall.jpg"
                alt="Spectacle frames displayed on a wall"
                fill
                sizes="(min-width: 1024px) 20vw, 40vw"
                className="object-cover transition duration-700 hover:scale-105"
              />
            </div>
            <div className="absolute bottom-0 right-0 w-[46%] animate-float-slow overflow-hidden rounded-[var(--radius-xl)] border-4 border-ink shadow-2xl" style={{ aspectRatio: "3 / 4" }}>
              <Image src="/images/photos/eye-chart.jpg" alt="An eye chart on a lightbox" fill sizes="(min-width: 1024px) 14vw, 30vw" className="object-cover" />
            </div>
          </div>
        </Reveal>
        <Stagger as="ul" className="grid gap-4 sm:grid-cols-2">
          {content.features.map((f, i) => {
            const Icon = WHY_ICONS[i] ?? BadgeCheck;
            return (
              <StaggerItem
                as="li"
                key={f.title}
                className="group rounded-[var(--radius-lg)] border border-white/10 bg-white/[0.03] p-6 transition duration-300 hover:-translate-y-1 hover:border-gold/40 hover:bg-white/[0.06]"
              >
                <Icon className="size-7 text-gold transition duration-500 group-hover:scale-110" />
                <h3 className="mt-4 text-lg font-bold text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/60">{f.description}</p>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}

// ───────────── I. Customer reviews (moderated, real only) ─────────────
async function Reviews() {
  const reviews = await getHomepageReviews(3);
  if (reviews.length === 0) return null;
  return (
    <section className="section-y bg-cream">
      <div className="container-page">
        <Reveal>
          <SectionHeading eyebrow="Reviews" title="What our customers say" subtitle="Genuine reviews from customers, published after moderation." />
        </Reveal>
        <Stagger as="ul" className="mt-12 grid gap-5 md:grid-cols-3">
          {reviews.map((r) => (
            <StaggerItem
              as="li"
              key={r.id}
              className="flex flex-col rounded-[var(--radius-lg)] border border-line bg-white p-6 shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-lift"
            >
              <Stars value={r.rating} />
              {r.title && <p className="mt-4 font-display font-bold text-ink">{r.title}</p>}
              <blockquote className="mt-2 line-clamp-5 text-sm leading-relaxed text-ink-3">“{r.body}”</blockquote>
              <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
                <span>
                  <span className="block font-semibold text-ink">{r.authorName}</span>
                  {r.isVerifiedPurchase && <span className="text-success">Verified purchase</span>}
                </span>
                <Link href={`/lenses/${r.product.slug}`} className="max-w-[55%] truncate text-right hover:text-ink">
                  {r.product.name}
                </Link>
              </div>
              <span className="sr-only">Reviewed on {formatDate(r.createdAt)}</span>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

// ───────────── J. Prescription + help CTA ─────────────
async function HelpCta() {
  const settings = await getSettings();
  const wa = whatsappLink(settings.whatsappNumber, whatsappMessages.support(settings.businessName));
  return (
    <section className="section-y bg-white">
      <div className="container-page grid gap-5 lg:grid-cols-2">
        <Reveal className="relative overflow-hidden rounded-[var(--radius-xl)] bg-ink p-8 text-white sm:p-10">
          <Image src="/images/photos/eye-chart.jpg" alt="" fill sizes="(min-width: 1024px) 45vw, 90vw" className="hidden object-cover object-right opacity-20 sm:block" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#101010] via-[#101010]/85 to-transparent" />
          <div aria-hidden className="absolute -bottom-24 -right-24 size-72 animate-spin-slow rounded-full border-[28px] border-dashed border-gold/10" />
          <div className="relative">
            <FileText className="size-9 text-gold" />
            <h2 className="mt-5 text-2xl font-bold text-white sm:text-3xl">Have your prescription ready?</h2>
            <p className="mt-3 max-w-md text-white/65">Upload a clear photo or PDF, or type in your power. It is stored privately and checked by an optician before your lenses are made.</p>
            <Button asChild variant="gold" size="lg" className="mt-7">
              <Link href="/upload-prescription">
                <Upload /> Upload prescription
              </Link>
            </Button>
          </div>
        </Reveal>
        <Reveal delay={0.12} className="relative overflow-hidden rounded-[var(--radius-xl)] border border-line bg-cream p-8 sm:p-10">
          <Headset className="size-9 text-gold-deep" />
          <h2 className="mt-5 text-2xl font-bold sm:text-3xl">Not sure which lens is right?</h2>
          <p className="mt-3 max-w-md text-muted">Talk to our lens experts. We&apos;ll help you choose based on your power, lifestyle and budget.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            {wa && (
              <Button asChild size="lg" className="surface-dark bg-[#25D366] text-white hover:bg-[#1fb857] dark:bg-[#25D366] dark:text-white dark:hover:bg-[#1fb857]">
                <a href={wa} target="_blank" rel="noopener noreferrer">
                  <MessageCircle /> Chat on WhatsApp
                </a>
              </Button>
            )}
            <Button asChild variant="outline" size="lg">
              <Link href="/lens-finder?type=NOT_SURE">Request a callback</Link>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <Hero />
      <Ticker />
      <TrustBadges />
      <BrandCards />
      <LensFinderTeaser />
      <Banners />
      <FeaturedLenses />
      <HowItWorks />
      <PopularCategories />
      <WhyChooseUs />
      <Reviews />
      <HelpCta />
    </>
  );
}
