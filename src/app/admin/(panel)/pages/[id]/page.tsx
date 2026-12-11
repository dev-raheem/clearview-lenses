import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils";
import { getPage } from "@/lib/services/admin/content";
import { RESERVED_PAGE_SLUGS } from "@/lib/validation/admin/content";
import { PageHeader } from "@/components/admin/ui";
import { PageForm } from "@/components/admin/content-page-form";
import { updatePageAction } from "../actions";

export const metadata: Metadata = { title: "Edit page" };

export default async function EditCmsPage({ params }: PageProps<"/admin/pages/[id]">) {
  await requireStaff("content:write");
  const { id } = await params;
  const page = await getPage(id);
  if (!page) notFound();
  return (
    <>
      <PageHeader title={page.title} description={`Last updated ${formatDateTime(page.updatedAt)}`} back={{ href: "/admin/pages", label: "All pages" }} />
      <PageForm
        key={page.updatedAt.toISOString()}
        action={updatePageAction.bind(null, page.id)}
        mode="edit"
        reservedSlugs={RESERVED_PAGE_SLUGS}
        initial={{ slug: page.slug, title: page.title, body: page.body, seoTitle: page.seoTitle, seoDescription: page.seoDescription, isPublished: page.isPublished }}
      />
    </>
  );
}
