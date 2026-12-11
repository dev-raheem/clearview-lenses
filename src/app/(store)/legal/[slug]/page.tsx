import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedPage, getPublishedPageSlugs } from "@/lib/services/content";
import { markdownExcerpt } from "@/lib/markdown";
import { formatDate } from "@/lib/utils";
import { Markdown } from "@/components/store/markdown";
import { Breadcrumbs } from "@/components/store/catalog-view";

export async function generateStaticParams() {
  const pages = (await getPublishedPageSlugs()).filter((p) => p.slug !== "about");
  return pages.length ? pages.map((p) => ({ slug: p.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata(props: PageProps<"/legal/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const page = slug === "about" ? null : await getPublishedPage(slug);
  if (!page) return { title: "Page not found" };
  return { title: page.seoTitle ?? page.title, description: page.seoDescription ?? markdownExcerpt(page.body), alternates: { canonical: `/legal/${page.slug}` } };
}

export default async function LegalPage(props: PageProps<"/legal/[slug]">) {
  const { slug } = await props.params;
  const page = slug === "about" ? null : await getPublishedPage(slug);
  if (!page) notFound();
  return (
    <div className="container-page max-w-3xl py-10 sm:py-14">
      <Breadcrumbs items={[{ href: "/", label: "Home" }, { label: page.title }]} />
      <h1 className="mt-6 text-3xl font-extrabold sm:text-4xl">{page.title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated {formatDate(page.updatedAt)}</p>
      <div className="mt-6 h-px w-12 bg-gold" />
      <article className="mt-8">
        <Markdown source={page.body} />
      </article>
    </div>
  );
}
