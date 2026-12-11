import type { Metadata } from "next";
import { ImageOff, Trash2 } from "lucide-react";
import { ActionButton } from "@/components/admin/client";
import { CategoryDialog } from "@/components/admin/catalog-taxonomy-dialogs";
import { DataTable, PageHeader, type Column } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteCategory, saveCategory } from "./actions";

export const metadata: Metadata = { title: "Categories" };

async function getCategories() {
  return db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true } } } });
}
type Row = Awaited<ReturnType<typeof getCategories>>[number];

export default async function CategoriesPage() {
  await requireStaff("catalog:write");
  const categories = await getCategories();

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Category",
      cell: (c) => (
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-cream">
            {c.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.imageUrl} alt="" className="size-full object-cover" loading="lazy" />
            ) : (
              <ImageOff className="size-4 text-muted" aria-hidden />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-ink">{c.name}</p>
            {c.description && <p className="line-clamp-1 max-w-sm text-[12px] text-muted">{c.description}</p>}
          </div>
        </div>
      ),
    },
    { key: "slug", header: "Slug", cell: (c) => <span className="font-mono text-[12.5px]">{c.slug}</span> },
    { key: "products", header: "Products", align: "right", cell: (c) => c._count.products },
    { key: "sort", header: "Sort", align: "right", cell: (c) => c.sortOrder },
    { key: "status", header: "Status", cell: (c) => (c.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Inactive</Badge>) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (c) => (
        <div className="flex justify-end gap-1">
          <CategoryDialog
            action={saveCategory.bind(null, c.id)}
            category={{ id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", imageUrl: c.imageUrl, isActive: c.isActive, sortOrder: c.sortOrder, seoTitle: c.seoTitle ?? "", seoDescription: c.seoDescription ?? "" }}
          />
          <ActionButton
            size="icon-sm"
            variant="ghost"
            aria-label={`Delete ${c.name}`}
            title="Delete"
            action={deleteCategory.bind(null, c.id)}
            confirm={{
              title: `Delete “${c.name}”?`,
              description: c._count.products ? `${c._count.products} product(s) will be removed from this category. The products themselves are not deleted.` : "This category has no products.",
              confirmLabel: "Delete category",
              destructive: true,
            }}
          >
            <Trash2 className="text-danger" />
          </ActionButton>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Categories" description="Group lens products for browsing and filtering in the store." actions={<CategoryDialog action={saveCategory.bind(null, null)} />} />
      <DataTable columns={columns} rows={categories} rowKey={(c) => c.id} empty="No categories yet." />
    </>
  );
}
