import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/utils";
import { listPages } from "@/lib/services/admin/content";
import { RESERVED_PAGE_SLUGS } from "@/lib/validation/admin/content";
import { DataTable, PageHeader, type Column } from "@/components/admin/ui";
import { ActionButton } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { deletePageAction } from "./actions";

export const metadata: Metadata = { title: "Pages & Content" };

/** Public URL of a CMS page on the storefront. */
function publicPath(slug: string) {
  return slug === "about" ? "/about" : `/legal/${slug}`;
}

export default async function PagesListPage() {
  await requireStaff("content:write");
  const pages = await listPages();
  const reserved = new Set<string>(RESERVED_PAGE_SLUGS);
  const missing = RESERVED_PAGE_SLUGS.filter((s) => !pages.some((p) => p.slug === s));

  type Row = (typeof pages)[number];
  const columns: Column<Row>[] = [
    {
      key: "title",
      header: "Page",
      cell: (p) => (
        <div>
          <Link href={`/admin/pages/${p.id}`} className="font-semibold text-ink hover:underline">
            {p.title}
          </Link>
          <p className="font-mono text-[12px] text-muted">{publicPath(p.slug)}</p>
        </div>
      ),
    },
    { key: "type", header: "Type", cell: (p) => (reserved.has(p.slug) ? <Badge tone="gold">Required page</Badge> : <Badge tone="neutral">Custom</Badge>) },
    { key: "status", header: "Status", cell: (p) => (p.isPublished ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>) },
    { key: "updated", header: "Last updated", cell: (p) => formatDateTime(p.updatedAt) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (p) => (
        <div className="flex justify-end gap-2">
          {p.isPublished && (
            <Button asChild variant="ghost" size="icon-sm" aria-label={`View ${p.title} on the storefront`}>
              <Link href={publicPath(p.slug)} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/pages/${p.id}`}>Edit</Link>
          </Button>
          <ActionButton
            action={deletePageAction.bind(null, p.id)}
            variant="ghost"
            size="sm"
            className="text-danger"
            confirm={
              reserved.has(p.slug)
                ? {
                    title: `Delete the required “${p.title}” page?`,
                    description: `The storefront links to ${publicPath(p.slug)} from the footer and policies. Deleting it leaves customers with a missing page and may breach payment-gateway and consumer-law requirements. Consider unpublishing or editing it instead.`,
                    confirmLabel: "Delete anyway",
                    destructive: true,
                  }
                : { title: `Delete “${p.title}”?`, description: "The page will be removed permanently.", confirmLabel: "Delete", destructive: true }
            }
          >
            Delete
          </ActionButton>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Pages & Content"
        description="Policy and information pages written in Markdown."
        actions={
          <Button asChild>
            <Link href="/admin/pages/new">
              <Plus /> New page
            </Link>
          </Button>
        }
      />
      {missing.length > 0 && (
        <div className="mb-4 rounded-[var(--radius-md)] border border-warning/20 bg-warning-soft px-4 py-3 text-sm text-warning">
          Missing required pages:{" "}
          {missing.map((s) => (
            <Link key={s} href={`/admin/pages/new?slug=${s}`} className="mr-2 font-mono underline underline-offset-2">
              {s}
            </Link>
          ))}
          – create them with exactly these slugs so footer links work.
        </div>
      )}
      <DataTable columns={columns} rows={pages} rowKey={(p) => p.id} empty="No pages yet." />
    </>
  );
}
