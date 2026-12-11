import type { Metadata } from "next";
import { ProductForm, type ProductFormDefaults } from "@/components/admin/catalog-product-form";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth/session";
import { getProductFormOptions } from "@/lib/services/admin/catalog";
import { LENS_TYPE_LABELS, STOCK_LABELS } from "@/lib/services/catalog";
import { saveProduct } from "../actions";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage() {
  await requireStaff("products:write");
  const { brands, categories, lensOptions } = await getProductFormOptions();

  // Pre-select every active option, with the cheapest of each kind as the default.
  const active = lensOptions.filter((o) => o.isActive);
  const cheapest = (kind: "INDEX" | "COATING") => [...active.filter((o) => o.kind === kind)].sort((a, b) => a.defaultPriceDelta - b.defaultPriceDelta)[0]?.id;
  const defaultIds = new Set([cheapest("INDEX"), cheapest("COATING")].filter(Boolean));

  const defaults: ProductFormDefaults = {
    name: "",
    slug: "",
    sku: "",
    brandId: "",
    categoryIds: [],
    lensType: "SINGLE_VISION",
    shortDescription: "",
    description: "",
    features: [],
    regularPrice: null,
    salePrice: null,
    stockStatus: "IN_STOCK",
    stockQuantity: null,
    isActive: false,
    isFeatured: false,
    requiresPrescription: true,
    minSph: -8,
    maxSph: 6,
    maxCyl: 4,
    seoTitle: "",
    seoDescription: "",
    images: [],
    lensOptions: active.map((o) => ({ lensOptionId: o.id, priceDelta: null, isDefault: defaultIds.has(o.id) })),
  };

  return (
    <>
      <PageHeader title="Add product" description="New products start hidden. Tick “Visible in store” when the listing is ready." back={{ href: "/admin/products", label: "Products" }} />
      <ProductForm
        action={saveProduct.bind(null, null)}
        defaults={defaults}
        brands={brands.map((b) => ({ value: b.id, label: b.isActive ? b.name : `${b.name} (inactive)` }))}
        categories={categories.map((c) => ({ value: c.id, label: c.isActive ? c.name : `${c.name} (inactive)` }))}
        lensOptions={lensOptions}
        lensTypes={Object.entries(LENS_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
        stockStatuses={Object.entries(STOCK_LABELS).map(([value, label]) => ({ value, label }))}
        isNew
        archived={false}
        canWrite
      />
    </>
  );
}
