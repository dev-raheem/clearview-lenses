import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Eye, EyeOff, ImageOff, Pencil, Plus, Star } from "lucide-react";
import { ActionButton, FilterBar } from "@/components/admin/client";
import { SortSelect } from "@/components/admin/catalog-shared";
import { DataTable, PageHeader, Pagination, type Column } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { listAdminProducts, parseAdminProductFilters, PRODUCT_SORTS } from "@/lib/services/admin/catalog";
import { LENS_TYPE_LABELS, STOCK_LABELS } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";
import { setProductFeatured, setProductVisibility } from "./actions";

export const metadata: Metadata = { title: "Products" };

type Row = Awaited<ReturnType<typeof listAdminProducts>>["items"][number];

const STOCK_TONE = { IN_STOCK: "success", LOW_STOCK: "warning", OUT_OF_STOCK: "danger", MADE_TO_ORDER: "info" } as const;

export default async function ProductsPage(props: PageProps<"/admin/products">) {
  const user = await requireStaff("products:read");
  const sp = await props.searchParams;
  const filters = parseAdminProductFilters(sp);
  const canWrite = can(user.role, "products:write");

  const [{ items, total, page, pageCount }, brands, categories] = await Promise.all([
    listAdminProducts(filters),
    db.brand.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true } }),
  ]);

  const columns: Column<Row>[] = [
    {
      key: "product",
      header: "Product",
      cell: (p) => (
        <div className="flex min-w-[220px] items-center gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-cream">
            {p.images[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.images[0].url} alt="" className="size-full object-cover" loading="lazy" />
            ) : (
              <ImageOff className="size-4 text-muted" aria-hidden />
            )}
          </div>
          <div className="min-w-0">
            <Link href={`/admin/products/${p.id}`} className="font-semibold text-ink hover:underline">
              {p.name}
            </Link>
            <p className="truncate text-[12px] text-muted">
              {p.brand.name} · {p.categories.map((c) => c.name).join(", ") || "No category"}
            </p>
          </div>
        </div>
      ),
    },
    { key: "sku", header: "SKU", cell: (p) => <span className="font-mono text-[12.5px]">{p.sku}</span> },
    { key: "type", header: "Lens type", cell: (p) => <span className="whitespace-nowrap">{LENS_TYPE_LABELS[p.lensType]}</span> },
    {
      key: "price",
      header: "Price",
      align: "right",
      cell: (p) =>
        p.salePrice !== null && p.salePrice < p.regularPrice ? (
          <div className="whitespace-nowrap">
            <span className="font-semibold text-ink">{formatINR(p.salePrice)}</span>
            <span className="ml-1.5 text-[12px] text-muted line-through">{formatINR(p.regularPrice)}</span>
          </div>
        ) : (
          <span className="whitespace-nowrap font-semibold text-ink">{formatINR(p.regularPrice)}</span>
        ),
    },
    {
      key: "stock",
      header: "Stock",
      cell: (p) => (
        <Badge tone={STOCK_TONE[p.stockStatus]}>
          {STOCK_LABELS[p.stockStatus]}
          {p.stockQuantity !== null ? ` · ${p.stockQuantity}` : ""}
        </Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => (
        <div className="flex flex-wrap gap-1">
          {p.archivedAt ? <Badge tone="neutral">Archived</Badge> : p.isActive ? <Badge tone="success">Visible</Badge> : <Badge tone="warning">Hidden</Badge>}
          {p.isFeatured && (
            <Badge tone="gold">
              <Star className="size-3" aria-hidden /> Featured
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (p) => (
        <div className="flex justify-end gap-1">
          {canWrite && !p.archivedAt && (
            <>
              <ActionButton size="icon-sm" variant="ghost" action={setProductVisibility.bind(null, p.id, !p.isActive)} title={p.isActive ? "Hide from store" : "Publish to store"} aria-label={p.isActive ? `Hide ${p.name}` : `Publish ${p.name}`}>
                {p.isActive ? <EyeOff /> : <Eye />}
              </ActionButton>
              <ActionButton size="icon-sm" variant="ghost" action={setProductFeatured.bind(null, p.id, !p.isFeatured)} title={p.isFeatured ? "Unfeature" : "Feature"} aria-label={p.isFeatured ? `Unfeature ${p.name}` : `Feature ${p.name}`}>
                <Star className={cn(p.isFeatured && "fill-gold text-gold-deep")} />
              </ActionButton>
            </>
          )}
          <Link href={`/admin/products/${p.id}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`${canWrite ? "Edit" : "View"} ${p.name}`} title={canWrite ? "Edit" : "View"}>
            <Pencil />
          </Link>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Products"
        description="Lens products, pricing, lens options and visibility."
        actions={
          canWrite && (
            <Link href="/admin/products/new" className={buttonVariants({ size: "sm" })}>
              <Plus /> Add product
            </Link>
          )
        }
      />
      <Suspense>
        <FilterBar
          className="sm:flex-wrap [&>div:first-child]:min-w-[16rem]"
          searchPlaceholder="Search by name or SKU…"
          filters={[
            { name: "brand", label: "Brand", options: brands.map((b) => ({ value: b.id, label: b.name })) },
            { name: "category", label: "Category", options: categories.map((c) => ({ value: c.id, label: c.name })) },
            {
              name: "status",
              label: "Status",
              options: [
                { value: "active", label: "Visible" },
                { value: "hidden", label: "Hidden" },
                { value: "archived", label: "Archived" },
              ],
            },
            {
              name: "featured",
              label: "Featured",
              options: [
                { value: "yes", label: "Featured" },
                { value: "no", label: "Not featured" },
              ],
            },
          ]}
        />
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted">
            {total} product{total === 1 ? "" : "s"}
            {filters.status === "archived" ? " (archived)" : ""}
          </p>
          <SortSelect defaultValue="newest" options={Object.entries(PRODUCT_SORTS).map(([value, label]) => ({ value, label }))} />
        </div>
      </Suspense>
      <DataTable
        columns={columns}
        rows={items}
        rowKey={(p) => p.id}
        empty={filters.q || filters.brand || filters.category || filters.status || filters.featured ? "No products match these filters." : canWrite ? "No products yet — add your first lens product." : "No products yet."}
      />
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/products" searchParams={sp} />
    </>
  );
}
