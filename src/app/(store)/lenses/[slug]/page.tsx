import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CircleCheck, PackageCheck, ShieldCheck, Stethoscope, Truck } from "lucide-react";
import { getActiveCatalog, getApprovedReviews, getPricingRules, getProductBySlug, LENS_TYPE_LABELS, STOCK_LABELS, toPricingProduct, type CatalogProduct } from "@/lib/services/catalog";
import { getSettings } from "@/lib/services/settings";
import { getCurrentUser } from "@/lib/auth/session";
import { listPrescriptionsForUser } from "@/lib/services/prescriptions";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { formatINR } from "@/lib/money";
import { absoluteUrl, formatDate, formatDiopter } from "@/lib/utils";
import { Badge, Skeleton } from "@/components/ui/misc";
import { Breadcrumbs } from "@/components/store/catalog-view";
import { ProductCard, Stars } from "@/components/store/product-card";
import { Stagger, StaggerItem } from "@/components/shared/reveal";
import { ProductGallery } from "@/components/store/product-gallery";
import { ProductConfigurator, type ConfiguratorOption, type SavedRx } from "@/components/store/product-configurator";
import { ReviewForm } from "@/components/store/review-form";
import { JsonLd } from "@/components/store/json-ld";

export async function generateStaticParams() {
  const catalog = await getActiveCatalog();
  return catalog.length ? catalog.map((p) => ({ slug: p.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata(props: PageProps<"/lenses/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: "Lens not found" };
  const description = product.seoDescription ?? product.shortDescription ?? `Buy ${product.name} online with expert prescription verification.`;
  const image = product.images[0]?.url;
  return {
    title: product.seoTitle ?? product.name,
    description,
    alternates: { canonical: `/lenses/${product.slug}` },
    openGraph: { title: product.name, description, url: `/lenses/${product.slug}`, ...(image ? { images: [{ url: image }] } : {}) },
  };
}

function configuratorOptions(product: CatalogProduct): ConfiguratorOption[] {
  return product.options
    .filter((o) => o.isActive)
    .map((o) => ({
      lensOptionId: o.lensOptionId,
      kind: o.kind as "INDEX" | "COATING",
      code: o.code,
      name: o.name,
      description: o.description,
      delta: o.priceDelta ?? o.defaultPriceDelta,
      isDefault: o.isDefault,
    }));
}

async function ConfiguratorSection({ product, searchParams }: { product: CatalogProduct; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, rules, user, settings] = await Promise.all([searchParams, getPricingRules(), getCurrentUser(), getSettings()]);
  const options = configuratorOptions(product);
  const byCode = (kind: "INDEX" | "COATING", code: unknown) => (typeof code === "string" ? options.find((o) => o.kind === kind && o.code === code)?.lensOptionId ?? null : null);

  let saved: SavedRx[] = [];
  if (user) {
    const list = await listPrescriptionsForUser(user.id);
    saved = list
      .filter((p) => p.status !== "REJECTED")
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        reference: p.reference,
        status: p.status,
        createdAt: p.createdAt.toISOString(),
        label: p.fileName && p.rightSph === null && p.leftSph === null ? `Uploaded file – ${p.customerName}` : `${p.customerName} · R ${formatDiopter(p.rightSph)} / L ${formatDiopter(p.leftSph)}`,
        powers: { rightSph: p.rightSph, rightCyl: p.rightCyl, leftSph: p.leftSph, leftCyl: p.leftCyl },
      }));
  }

  return (
    <ProductConfigurator
      product={{ id: product.id, name: product.name, slug: product.slug, outOfStock: product.stockStatus === "OUT_OF_STOCK", requiresPrescription: product.requiresPrescription }}
      pricing={toPricingProduct(product)}
      options={options}
      rules={rules}
      initial={{ indexOptionId: byCode("INDEX", sp.index), coatingOptionId: byCode("COATING", sp.coating) }}
      user={{ signedIn: !!user, defaults: user ? { customerName: user.name, phone: user.phone ?? "", email: user.email } : undefined }}
      savedPrescriptions={saved}
      whatsappUrl={whatsappLink(settings.whatsappNumber, whatsappMessages.product(product.name, absoluteUrl(`/lenses/${product.slug}`)))}
    />
  );
}

function ConfiguratorFallback({ product }: { product: CatalogProduct }) {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="rounded-[var(--radius-lg)] border border-line bg-cream p-5">
        <p className="text-xs text-muted">Price per pair from</p>
        <p className="mt-1 font-display text-3xl font-extrabold">{formatINR(product.fromPrice)}</p>
      </div>
      <Skeleton className="h-36" />
      <Skeleton className="h-36" />
      <Skeleton className="h-12" />
    </div>
  );
}

async function ReviewFormSection({ productId, slug }: { productId: string; slug: string }) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <p className="rounded-[var(--radius-lg)] border border-dashed border-line-strong p-5 text-sm text-muted">
        <Link href={`/login?next=/lenses/${slug}%23reviews`} className="font-semibold text-ink underline underline-offset-2">
          Sign in
        </Link>{" "}
        to write a review.
      </p>
    );
  }
  return <ReviewForm productId={productId} />;
}

function ProductSkeleton() {
  return (
    <div className="container-page grid gap-10 py-10 lg:grid-cols-2 lg:gap-14" aria-busy="true" aria-label="Loading lens">
      <Skeleton className="aspect-square rounded-[var(--radius-xl)]" />
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-32" />
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

export default function ProductPage(props: PageProps<"/lenses/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ProductContent(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await props.params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [reviews, catalog, settings] = await Promise.all([getApprovedReviews(product.id), getActiveCatalog(), getSettings()]);
  const related = catalog
    .filter((p) => p.id !== product.id && (p.lensType === product.lensType || p.brand.id === product.brand.id))
    .sort((a, b) => Number(b.lensType === product.lensType) - Number(a.lensType === product.lensType) || Number(b.isFeatured) - Number(a.isFeatured))
    .slice(0, 4);

  const assurances = [
    { icon: Stethoscope, text: "Prescription verified by an optician" },
    { icon: Truck, text: `Delivery across ${settings.serviceLocations.join(", ")}` },
    settings.warrantyMonths ? { icon: ShieldCheck, text: `${settings.warrantyMonths}-month warranty on manufacturing defects` } : null,
    settings.returnPolicy ? { icon: PackageCheck, text: "Free remake if lenses are defective" } : null,
  ].filter((a): a is { icon: typeof Truck; text: string } => !!a);

  const productUrl = absoluteUrl(`/lenses/${product.slug}`);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description ?? product.shortDescription ?? undefined,
    image: product.images.map((i) => absoluteUrl(i.url)),
    brand: { "@type": "Brand", name: product.brand.name },
    category: LENS_TYPE_LABELS[product.lensType],
    url: productUrl,
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      price: (product.fromPrice / 100).toFixed(2),
      availability: product.stockStatus === "OUT_OF_STOCK" ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: settings.businessName },
    },
    ...(product.rating.count > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating.average, reviewCount: product.rating.count } } : {}),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <div className="container-page py-6 sm:py-8">
        <Breadcrumbs items={[{ href: "/", label: "Home" }, { href: "/lenses", label: "Lenses" }, { href: `/brands/${product.brand.slug}`, label: product.brand.name }, { label: product.name }]} />
      </div>

      <div className="container-page grid gap-10 pb-16 lg:grid-cols-2 lg:gap-14">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <ProductGallery images={product.images} name={product.name} />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {assurances.map((a) => (
              <li key={a.text} className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line px-4 py-3 text-[13px] text-ink-3">
                <a.icon className="size-5 shrink-0 text-gold-deep" /> {a.text}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/brands/${product.brand.slug}`} className="rounded-full bg-ink px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">
              {product.brand.name}
            </Link>
            <Badge tone="neutral">{LENS_TYPE_LABELS[product.lensType]}</Badge>
            <Badge tone={product.stockStatus === "OUT_OF_STOCK" ? "danger" : product.stockStatus === "LOW_STOCK" ? "warning" : "success"}>{STOCK_LABELS[product.stockStatus]}</Badge>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">{product.name}</h1>
          {product.shortDescription && <p className="mt-3 text-base text-muted">{product.shortDescription}</p>}
          {product.rating.count > 0 && (
            <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
              <Stars value={product.rating.average} /> {product.rating.average.toFixed(1)} · {product.rating.count} review{product.rating.count === 1 ? "" : "s"}
            </a>
          )}
          <p className="mt-2 text-xs text-muted">SKU {product.sku}</p>

          <div className="mt-8">
            <Suspense fallback={<ConfiguratorFallback product={product} />}>
              <ConfiguratorSection product={product} searchParams={props.searchParams} />
            </Suspense>
          </div>
        </div>
      </div>

      <section className="border-t border-line bg-cream">
        <div className="container-page grid gap-10 py-14 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-2xl font-bold">About this lens</h2>
            {product.description && <p className="prose-cv mt-4 whitespace-pre-line">{product.description}</p>}
            {product.features.length > 0 && (
              <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {product.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-ink-3">
                    <CircleCheck className="mt-0.5 size-4 shrink-0 text-gold-deep" /> {f}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-[var(--radius-lg)] border border-line bg-white p-6">
            <h3 className="font-display text-lg font-bold">Specifications</h3>
            <dl className="mt-4 divide-y divide-line text-sm">
              {[
                ["Brand", product.brand.name],
                ["Lens type", LENS_TYPE_LABELS[product.lensType]],
                ["Sphere range", `${formatDiopter(product.minSph)} to ${formatDiopter(product.maxSph)}`],
                ["Max cylinder", `±${product.maxCyl.toFixed(2)}`],
                ["Index options", product.options.filter((o) => o.kind === "INDEX").map((o) => o.code).join(", ") || "—"],
                ["Coatings", product.options.filter((o) => o.kind === "COATING").map((o) => o.name).join(", ") || "—"],
                ["Prescription", product.requiresPrescription ? "Required (verified by optician)" : "Not required"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-medium text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-muted">Powers outside the standard range can often still be made – request a price confirmation and our optician will advise.</p>
          </div>
        </div>
      </section>

      <section id="reviews" className="container-page scroll-mt-28 py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-2xl font-bold">Customer reviews</h2>
            {reviews.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No reviews yet. Bought this lens? Be the first to share your experience.</p>
            ) : (
              <ul className="mt-6 divide-y divide-line">
                {reviews.map((r) => (
                  <li key={r.id} className="py-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <Stars value={r.rating} />
                      {r.title && <p className="font-semibold text-ink">{r.title}</p>}
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-3">{r.body}</p>
                    <p className="mt-2 text-xs text-muted">
                      {r.authorName} · {formatDate(r.createdAt)}
                      {r.isVerifiedPurchase && <span className="ml-2 text-success">Verified purchase</span>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <Suspense fallback={<Skeleton className="h-64" />}>
              <ReviewFormSection productId={product.id} slug={product.slug} />
            </Suspense>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="border-t border-line bg-white">
          <div className="container-page py-14">
            <h2 className="text-2xl font-bold">You may also like</h2>
            <Stagger className="mt-8 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
              {related.map((p) => (
                <StaggerItem key={p.id} className="flex">
                  <ProductCard product={p} />
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </section>
      )}
    </>
  );
}
