import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { ProductDangerZone, ProductForm, type ProductFormDefaults } from "@/components/admin/catalog-product-form";
import { PageHeader } from "@/components/admin/ui";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getProductForEdit, getProductFormOptions } from "@/lib/services/admin/catalog";
import { LENS_TYPE_LABELS, STOCK_LABELS } from "@/lib/services/catalog";
import { formatDateTime } from "@/lib/utils";
import { deleteProduct, restoreProduct, saveProduct } from "../actions";

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  const user = await requireStaff("products:read");
  const { id } = await props.params;
  const [product, { brands, categories, lensOptions }] = await Promise.all([getProductForEdit(id), getProductFormOptions()]);
  if (!product) notFound();
  const canWrite = can(user.role, "products:write");
  const archived = product.archivedAt !== null;

  const defaults: ProductFormDefaults = {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    brandId: product.brandId,
    categoryIds: product.categories.map((c) => c.id),
    lensType: product.lensType,
    shortDescription: product.shortDescription ?? "",
    description: product.description ?? "",
    features: product.features,
    regularPrice: product.regularPrice,
    salePrice: product.salePrice,
    stockStatus: product.stockStatus,
    stockQuantity: product.stockQuantity,
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    requiresPrescription: product.requiresPrescription,
    minSph: product.minSph,
    maxSph: product.maxSph,
    maxCyl: product.maxCyl,
    seoTitle: product.seoTitle ?? "",
    seoDescription: product.seoDescription ?? "",
    images: product.images.map((i) => i.url),
    lensOptions: product.lensOptions,
  };

  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{product.sku}</span>
            {archived ? <Badge tone="neutral">Archived</Badge> : product.isActive ? <Badge tone="success">Visible</Badge> : <Badge tone="warning">Hidden</Badge>}
            <span>
              · {product._count.orderItems} order line{product._count.orderItems === 1 ? "" : "s"} · {product._count.reviews} review{product._count.reviews === 1 ? "" : "s"} · Updated {formatDateTime(product.updatedAt)}
            </span>
          </span>
        }
        back={{ href: "/admin/products", label: "Products" }}
        actions={
          product.isActive && !archived ? (
            <Link href={`/lenses/${product.slug}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ExternalLink /> View in store
            </Link>
          ) : null
        }
      />
      <ProductForm
        action={saveProduct.bind(null, product.id)}
        defaults={defaults}
        brands={brands.map((b) => ({ value: b.id, label: b.isActive ? b.name : `${b.name} (inactive)` }))}
        categories={categories.map((c) => ({ value: c.id, label: c.isActive ? c.name : `${c.name} (inactive)` }))}
        lensOptions={lensOptions}
        lensTypes={Object.entries(LENS_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
        stockStatuses={Object.entries(STOCK_LABELS).map(([value, label]) => ({ value, label }))}
        isNew={false}
        archived={archived}
        canWrite={canWrite}
      >
        {canWrite && <ProductDangerZone archived={archived} hasOrders={product._count.orderItems > 0} deleteAction={deleteProduct.bind(null, product.id)} restoreAction={restoreProduct.bind(null, product.id)} />}
      </ProductForm>
    </>
  );
}
