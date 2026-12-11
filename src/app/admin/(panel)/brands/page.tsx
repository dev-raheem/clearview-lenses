import type { Metadata } from "next";
import { ImageOff, Trash2 } from "lucide-react";
import { ActionButton } from "@/components/admin/client";
import { BrandDialog } from "@/components/admin/catalog-taxonomy-dialogs";
import { DataTable, PageHeader, type Column } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deleteBrand, saveBrand } from "./actions";

export const metadata: Metadata = { title: "Brands" };

async function getBrands() {
  return db.brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { _count: { select: { products: true, pricingRules: true } } } });
}
type Row = Awaited<ReturnType<typeof getBrands>>[number];

export default async function BrandsPage() {
  await requireStaff("catalog:write");
  const brands = await getBrands();

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: "Brand",
      cell: (b) => (
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-cream">
            {b.logoUrl || b.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={(b.logoUrl ?? b.imageUrl)!} alt="" className="size-full object-contain p-1" loading="lazy" />
            ) : (
              <ImageOff className="size-4 text-muted" aria-hidden />
            )}
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-ink">{b.name}</p>
            {b.tagline && <p className="line-clamp-1 max-w-sm text-[12px] text-muted">{b.tagline}</p>}
          </div>
        </div>
      ),
    },
    { key: "slug", header: "Slug", cell: (b) => <span className="font-mono text-[12.5px]">{b.slug}</span> },
    { key: "products", header: "Products", align: "right", cell: (b) => b._count.products },
    { key: "rules", header: "Pricing rules", align: "right", cell: (b) => b._count.pricingRules },
    { key: "sort", header: "Sort", align: "right", cell: (b) => b.sortOrder },
    { key: "status", header: "Status", cell: (b) => (b.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Inactive</Badge>) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (b) => (
        <div className="flex justify-end gap-1">
          <BrandDialog
            action={saveBrand.bind(null, b.id)}
            brand={{ id: b.id, name: b.name, slug: b.slug, tagline: b.tagline ?? "", description: b.description ?? "", logoUrl: b.logoUrl, imageUrl: b.imageUrl, isActive: b.isActive, sortOrder: b.sortOrder }}
          />
          {b._count.products === 0 ? (
            <ActionButton
              size="icon-sm"
              variant="ghost"
              aria-label={`Delete ${b.name}`}
              title="Delete"
              action={deleteBrand.bind(null, b.id)}
              confirm={{
                title: `Delete “${b.name}”?`,
                description: b._count.pricingRules ? `${b._count.pricingRules} brand-specific pricing rule(s) will also be deleted.` : "This cannot be undone.",
                confirmLabel: "Delete brand",
                destructive: true,
              }}
            >
              <Trash2 className="text-danger" />
            </ActionButton>
          ) : (
            <span className="inline-flex size-8 items-center justify-center text-muted/40" title="Brands with products cannot be deleted — deactivate instead">
              <Trash2 className="size-4" aria-hidden />
              <span className="sr-only">Delete unavailable: brand has products</span>
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Brands" description="Lens brands shown on the homepage and used for filtering and brand pricing rules." actions={<BrandDialog action={saveBrand.bind(null, null)} />} />
      <DataTable columns={columns} rows={brands} rowKey={(b) => b.id} empty="No brands yet." />
    </>
  );
}
