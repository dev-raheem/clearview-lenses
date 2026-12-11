import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getPublishedPage } from "@/lib/services/content";
import { getSettings } from "@/lib/services/settings";
import { markdownExcerpt } from "@/lib/markdown";
import { Markdown } from "@/components/store/markdown";
import { PageHero } from "@/components/store/catalog-view";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublishedPage("about");
  if (!page) return { title: "About us" };
  return { title: page.seoTitle ?? page.title, description: page.seoDescription ?? markdownExcerpt(page.body), alternates: { canonical: "/about" } };
}

export default async function AboutPage() {
  const [page, settings] = await Promise.all([getPublishedPage("about"), getSettings()]);
  if (!page) notFound();
  return (
    <>
      <PageHero eyebrow={settings.tagline} title={page.title} />
      <div className="container-page grid gap-12 py-12 sm:py-16 lg:grid-cols-[1fr_320px]">
        <article className="max-w-3xl">
          <Markdown source={page.body} />
        </article>
        <aside className="h-fit space-y-4 rounded-[var(--radius-xl)] bg-ink p-7 text-white">
          <p className="font-display text-xl font-bold text-white">Ready to see better?</p>
          <p className="text-sm text-white/65">Find the right lens for your prescription in a few minutes.</p>
          <Button asChild variant="gold" className="w-full">
            <Link href="/lens-finder">
              Start the lens finder <ArrowRight />
            </Link>
          </Button>
          <Button asChild variant="outline-light" className="w-full">
            <Link href="/help">Contact us</Link>
          </Button>
        </aside>
      </div>
    </>
  );
}
