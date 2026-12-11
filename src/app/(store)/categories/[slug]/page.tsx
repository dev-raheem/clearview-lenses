import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategories, getCategoryBySlug } from "@/lib/services/catalog";
import { Breadcrumbs, CatalogResults, CatalogSkeleton, PageHero } from "@/components/store/catalog-view";

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.length ? categories.map((c) => ({ slug: c.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata(props: PageProps<"/categories/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.seoTitle ?? category.name,
    description: category.seoDescription ?? category.description ?? `Shop ${category.name.toLowerCase()} with expert prescription verification.`,
    alternates: { canonical: `/categories/${category.slug}` },
  };
}

export default function CategoryPage(props: PageProps<"/categories/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="container-page py-14" aria-busy="true">
          <CatalogSkeleton />
        </div>
      }
    >
      <CategoryContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function CategoryContent(props: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await props.params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  return (
    <>
      <PageHero eyebrow="Category" title={category.name} description={category.description} image={category.imageUrl} />
      <div className="container-page py-10 sm:py-14">
        <div className="mb-6">
          <Breadcrumbs items={[{ href: "/", label: "Home" }, { href: "/lenses", label: "Lenses" }, { label: category.name }]} />
        </div>
        <Suspense fallback={<CatalogSkeleton />}>
          <CatalogResults searchParams={props.searchParams} basePath={`/categories/${category.slug}`} lock={{ category: category.slug }} />
        </Suspense>
      </div>
    </>
  );
}
