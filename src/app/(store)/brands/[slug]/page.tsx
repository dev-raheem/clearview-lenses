import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrandBySlug, getBrands } from "@/lib/services/catalog";
import { Breadcrumbs, CatalogResults, CatalogSkeleton, PageHero } from "@/components/store/catalog-view";

export async function generateStaticParams() {
  const brands = await getBrands();
  return brands.length ? brands.map((b) => ({ slug: b.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata(props: PageProps<"/brands/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const brand = await getBrandBySlug(slug);
  if (!brand) return { title: "Brand not found" };
  return {
    title: `${brand.name} Prescription Lenses`,
    description: brand.description ?? `Shop genuine ${brand.name} prescription lenses with expert verification and local delivery.`,
    alternates: { canonical: `/brands/${brand.slug}` },
  };
}

export default function BrandPage(props: PageProps<"/brands/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="container-page py-14" aria-busy="true">
          <CatalogSkeleton />
        </div>
      }
    >
      <BrandContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function BrandContent(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await props.params;
  const brand = await getBrandBySlug(slug);
  if (!brand) notFound();
  return (
    <>
      <PageHero eyebrow={brand.tagline ?? "Brand"} title={`${brand.name} lenses`} description={brand.description} />
      <div className="container-page py-10 sm:py-14">
        <div className="mb-6">
          <Breadcrumbs items={[{ href: "/", label: "Home" }, { href: "/lenses", label: "Lenses" }, { label: brand.name }]} />
        </div>
        <Suspense fallback={<CatalogSkeleton />}>
          <CatalogResults searchParams={props.searchParams} basePath={`/brands/${brand.slug}`} lock={{ brand: brand.slug }} />
        </Suspense>
      </div>
    </>
  );
}
