import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { RESERVED_PAGE_SLUGS } from "@/lib/validation/admin/content";
import { PageHeader } from "@/components/admin/ui";
import { PageForm } from "@/components/admin/content-page-form";
import { createPageAction } from "../actions";

export const metadata: Metadata = { title: "New page" };

export default async function NewCmsPage({ searchParams }: PageProps<"/admin/pages/new">) {
  await requireStaff("content:write");
  const sp = await searchParams;
  const preset = typeof sp.slug === "string" && (RESERVED_PAGE_SLUGS as readonly string[]).includes(sp.slug) ? sp.slug : null;
  return (
    <>
      <PageHeader title="New page" back={{ href: "/admin/pages", label: "All pages" }} />
      <PageForm
        action={createPageAction}
        mode="create"
        reservedSlugs={RESERVED_PAGE_SLUGS}
        initial={preset ? { slug: preset, title: "", body: "", seoTitle: null, seoDescription: null, isPublished: false } : undefined}
      />
    </>
  );
}
