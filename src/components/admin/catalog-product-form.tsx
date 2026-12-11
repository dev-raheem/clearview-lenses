"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArchiveRestore, Save, Trash2 } from "lucide-react";
import { ActionButton, ImageUploader } from "@/components/admin/client";
import { NameSlugFields, RupeeInput, paiseToInput, useCatalogForm } from "@/components/admin/catalog-shared";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FieldError, FormAlert, Input, NativeSelect, Textarea } from "@/components/ui/form";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import type { ActionResult } from "@/lib/actions/result";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

type Choice = { value: string; label: string };
type LensOptionChoice = { id: string; kind: "INDEX" | "COATING"; code: string; name: string; defaultPriceDelta: number; isActive: boolean };

export type ProductFormDefaults = {
  name: string;
  slug: string;
  sku: string;
  brandId: string;
  categoryIds: string[];
  lensType: string;
  shortDescription: string;
  description: string;
  features: string[];
  regularPrice: number | null;
  salePrice: number | null;
  stockStatus: string;
  stockQuantity: number | null;
  isActive: boolean;
  isFeatured: boolean;
  requiresPrescription: boolean;
  minSph: number;
  maxSph: number;
  maxCyl: number;
  seoTitle: string;
  seoDescription: string;
  images: string[];
  lensOptions: { lensOptionId: string; priceDelta: number | null; isDefault: boolean }[];
};

const KIND_LABELS = { INDEX: "Lens index (thickness)", COATING: "Coatings" } as const;

export function ProductForm({
  action,
  defaults,
  brands,
  categories,
  lensOptions,
  lensTypes,
  stockStatuses,
  isNew,
  archived,
  canWrite,
  children,
}: {
  action: (prev: ActionResult<{ id: string }> | null, fd: FormData) => Promise<ActionResult<{ id: string }>>;
  defaults: ProductFormDefaults;
  brands: Choice[];
  categories: Choice[];
  lensOptions: LensOptionChoice[];
  lensTypes: Choice[];
  stockStatuses: Choice[];
  isNew: boolean;
  archived: boolean;
  canWrite: boolean;
  /** Rendered below the form sections (e.g. the danger zone). */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { onSubmit, pending, fieldError, state } = useCatalogForm<{ id: string }>(action, {
    onSuccess: (res) => {
      if (isNew && res.ok && res.data?.id) router.push(`/admin/products/${res.data.id}`);
    },
  });

  const initialOffered = React.useMemo(() => Object.fromEntries(defaults.lensOptions.map((o) => [o.lensOptionId, o])), [defaults.lensOptions]);
  const [offered, setOffered] = React.useState<Record<string, boolean>>(() => Object.fromEntries(lensOptions.map((o) => [o.id, !!initialOffered[o.id]])));
  const [defaultByKind, setDefaultByKind] = React.useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const o of defaults.lensOptions) if (o.isDefault) out[lensOptions.find((l) => l.id === o.lensOptionId)?.kind ?? ""] = o.lensOptionId;
    return out;
  });

  const grouped = (["INDEX", "COATING"] as const).map((kind) => ({ kind, options: lensOptions.filter((o) => o.kind === kind) }));

  return (
    <form onSubmit={onSubmit} noValidate className={canWrite ? "pb-24" : undefined}>
      <fieldset disabled={!canWrite || pending} className="contents">
        {state && !state.ok && state.fieldErrors && Object.keys(state.fieldErrors).length > 0 && (
          <div className="mb-4">
            <FormAlert>{state.error}</FormAlert>
          </div>
        )}
        {archived && (
          <div className="mb-4">
            <FormAlert tone="warning">This product is archived: it is hidden from the store and kept only for order history. Restore it to make changes visible to customers.</FormAlert>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <Card>
              <CardHeader title="Product details" />
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <NameSlugFields defaultName={defaults.name} defaultSlug={defaults.slug} nameLabel="Product name" nameError={fieldError("name")} slugError={fieldError("slug")} />
                <Field label="SKU" name="sku" error={fieldError("sku")} hint="Unique stock-keeping code, e.g. CV-SV-160" required>
                  {(p) => <Input {...p} defaultValue={defaults.sku} maxLength={40} className="uppercase" autoComplete="off" />}
                </Field>
                <Field label="Brand" name="brandId" error={fieldError("brandId")} required>
                  {(p) => (
                    <NativeSelect {...p} defaultValue={defaults.brandId}>
                      <option value="">Select a brand…</option>
                      {brands.map((b) => (
                        <option key={b.value} value={b.value}>
                          {b.label}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field label="Lens type" name="lensType" error={fieldError("lensType")} required>
                  {(p) => (
                    <NativeSelect {...p} defaultValue={defaults.lensType}>
                      {lensTypes.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field label="Short description" name="shortDescription" error={fieldError("shortDescription")} hint="Shown on product cards (max 240 characters)" className="sm:col-span-2">
                  {(p) => <Textarea {...p} defaultValue={defaults.shortDescription} maxLength={240} rows={2} className="min-h-0" />}
                </Field>
                <Field label="Full description" name="description" error={fieldError("description")} className="sm:col-span-2">
                  {(p) => <Textarea {...p} defaultValue={defaults.description} maxLength={5000} rows={6} />}
                </Field>
                <Field label="Key features" name="features" error={fieldError("features") ?? firstIndexed(state, "features")} hint="One feature per line (up to 12)" className="sm:col-span-2">
                  {(p) => <Textarea {...p} defaultValue={defaults.features.join("\n")} rows={5} />}
                </Field>
              </div>
            </Card>

            <Card>
              <CardHeader title="Pricing & stock" description="Prices are per pair of lenses, in rupees, tax inclusive." />
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Regular price" name="regularPrice" error={fieldError("regularPrice")} required>
                  {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.regularPrice)} placeholder="2499" />}
                </Field>
                <Field label="Sale price" name="salePrice" error={fieldError("salePrice")} hint="Optional. Must be lower than the regular price.">
                  {(p) => <RupeeInput {...p} defaultValue={paiseToInput(defaults.salePrice)} placeholder="Leave blank for no sale" />}
                </Field>
                <Field label="Stock status" name="stockStatus" error={fieldError("stockStatus")} required>
                  {(p) => (
                    <NativeSelect {...p} defaultValue={defaults.stockStatus}>
                      {stockStatuses.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </Field>
                <Field label="Stock quantity" name="stockQuantity" error={fieldError("stockQuantity")} hint="Optional — lenses are usually made to order.">
                  {(p) => <Input {...p} type="number" min={0} step={1} inputMode="numeric" defaultValue={defaults.stockQuantity ?? ""} />}
                </Field>
              </div>
            </Card>

            <Card>
              <CardHeader title="Lens options" description="Choose which index and coating options customers can pick. Leave the price blank to use the option's default surcharge." />
              <div className="space-y-6 p-5">
                {fieldError("lensOptions") && <FormAlert>{fieldError("lensOptions")}</FormAlert>}
                {grouped.map(({ kind, options }) => (
                  <div key={kind}>
                    <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-muted">{KIND_LABELS[kind]}</h4>
                    {options.length === 0 ? (
                      <p className="text-sm text-muted">No {kind === "INDEX" ? "index" : "coating"} options exist yet. Add them under Lens Configurations.</p>
                    ) : (
                      <div className="divide-y divide-line rounded-[var(--radius-md)] border border-line">
                        {options.map((o) => {
                          const on = offered[o.id] ?? false;
                          const priceName = `opt_${o.id}_price`;
                          return (
                            <div key={o.id} className={cn("grid items-center gap-3 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_11rem_7rem]", !on && "bg-cream/40")}>
                              <Checkbox
                                name={`opt_${o.id}_on`}
                                checked={on}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setOffered((prev) => ({ ...prev, [o.id]: checked }));
                                  if (!checked && defaultByKind[kind] === o.id) setDefaultByKind((d) => ({ ...d, [kind]: "" }));
                                  if (checked && !defaultByKind[kind]) setDefaultByKind((d) => ({ ...d, [kind]: o.id }));
                                }}
                                label={
                                  <span>
                                    <span className="font-medium text-ink">{o.name}</span> <span className="text-[12px] text-muted">({o.code})</span>
                                    {!o.isActive && (
                                      <Badge tone="warning" className="ml-2">
                                        Inactive
                                      </Badge>
                                    )}
                                    <span className="block text-[12px] text-muted">Default surcharge: {o.defaultPriceDelta === 0 ? "included" : formatINR(o.defaultPriceDelta)}</span>
                                  </span>
                                }
                              />
                              <div>
                                <RupeeInput
                                  name={priceName}
                                  aria-label={`${o.name} price override`}
                                  disabled={!on}
                                  defaultValue={paiseToInput(initialOffered[o.id]?.priceDelta ?? null)}
                                  placeholder={on ? `Default ${paiseToInput(o.defaultPriceDelta) || "0"}` : "Not offered"}
                                  aria-invalid={fieldError(priceName) ? true : undefined}
                                  className="h-9"
                                />
                                <FieldError>{fieldError(priceName)}</FieldError>
                              </div>
                              <label className={cn("flex items-center gap-2 text-[13px]", on ? "cursor-pointer text-ink-3" : "text-muted/60")}>
                                <input type="radio" name={`default_${kind}`} value={o.id} disabled={!on} checked={on && defaultByKind[kind] === o.id} onChange={() => setDefaultByKind((d) => ({ ...d, [kind]: o.id }))} className="size-4 accent-ink" />
                                Default
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Images" description="The first image is the main product image. JPG, PNG or WebP." />
              <div className="p-5">
                <ImageUploader name="images" initial={defaults.images} scope="products" />
                <FieldError>{fieldError("images") ?? firstIndexed(state, "images")}</FieldError>
              </div>
            </Card>

            <Card>
              <CardHeader title="Search engine listing" description="Optional. Defaults to the product name and short description." />
              <div className="grid gap-4 p-5">
                <Field label="SEO title" name="seoTitle" error={fieldError("seoTitle")}>
                  {(p) => <Input {...p} defaultValue={defaults.seoTitle} maxLength={120} />}
                </Field>
                <Field label="SEO description" name="seoDescription" error={fieldError("seoDescription")}>
                  {(p) => <Textarea {...p} defaultValue={defaults.seoDescription} maxLength={300} rows={3} className="min-h-0" />}
                </Field>
              </div>
            </Card>
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader title="Visibility" />
              <div className="space-y-3 p-5">
                <Checkbox name="isActive" defaultChecked={defaults.isActive} disabled={archived} label={<span><span className="font-medium text-ink">Visible in store</span><span className="block text-[12px] text-muted">Hidden products can still be edited.</span></span>} />
                <Checkbox name="isFeatured" defaultChecked={defaults.isFeatured} label={<span><span className="font-medium text-ink">Featured</span><span className="block text-[12px] text-muted">Shown in featured sections on the homepage.</span></span>} />
                <Checkbox name="requiresPrescription" defaultChecked={defaults.requiresPrescription} label={<span><span className="font-medium text-ink">Requires prescription</span><span className="block text-[12px] text-muted">Customers must upload or enter a prescription.</span></span>} />
              </div>
            </Card>

            <Card>
              <CardHeader title="Categories" />
              <div className="space-y-2.5 p-5">
                {categories.length === 0 && <p className="text-sm text-muted">No categories yet.</p>}
                {categories.map((c) => (
                  <Checkbox key={c.value} name="categoryIds" value={c.value} defaultChecked={defaults.categoryIds.includes(c.value)} label={c.label} />
                ))}
                <FieldError>{fieldError("categoryIds")}</FieldError>
              </div>
            </Card>

            <Card>
              <CardHeader title="Power range" description="Prescriptions outside this range are flagged at checkout." />
              <div className="grid grid-cols-3 gap-3 p-5 lg:grid-cols-1 xl:grid-cols-3">
                <Field label="Min SPH" name="minSph" error={fieldError("minSph")} required>
                  {(p) => <Input {...p} type="number" step={0.25} min={-30} max={0} defaultValue={defaults.minSph} />}
                </Field>
                <Field label="Max SPH" name="maxSph" error={fieldError("maxSph")} required>
                  {(p) => <Input {...p} type="number" step={0.25} min={0} max={30} defaultValue={defaults.maxSph} />}
                </Field>
                <Field label="Max CYL" name="maxCyl" error={fieldError("maxCyl")} required>
                  {(p) => <Input {...p} type="number" step={0.25} min={0} max={10} defaultValue={defaults.maxCyl} />}
                </Field>
              </div>
            </Card>
          </div>
        </div>

        {children}

        {canWrite && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur lg:left-64">
            <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-8">
              <Button type="button" variant="outline" onClick={() => router.push("/admin/products")}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                <Save /> {isNew ? "Create product" : "Save changes"}
              </Button>
            </div>
          </div>
        )}
      </fieldset>
    </form>
  );
}

/** Zod array issues are keyed like "features.3"; surface the first one on the parent field. */
function firstIndexed(state: ActionResult<unknown> | null, prefix: string): string | undefined {
  if (!state || state.ok || !state.fieldErrors) return undefined;
  const key = Object.keys(state.fieldErrors).find((k) => k.startsWith(`${prefix}.`));
  return key ? state.fieldErrors[key] : undefined;
}

export function ProductDangerZone({
  archived,
  hasOrders,
  deleteAction,
  restoreAction,
}: {
  archived: boolean;
  hasOrders: boolean;
  deleteAction: () => Promise<ActionResult<{ archived: boolean }>>;
  restoreAction: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  return (
    <Card className="mt-5 border-danger/30">
      <CardHeader title="Danger zone" description={hasOrders ? "This product appears in past orders, so it can be archived but not permanently deleted." : "Permanently delete this product, its images and its reviews."} />
      <div className="flex flex-wrap gap-3 p-5">
        {archived ? (
          <ActionButton variant="outline" action={restoreAction} confirm={{ title: "Restore product?", description: "The product will be restored as hidden. Publish it when you are ready.", confirmLabel: "Restore" }}>
            <ArchiveRestore /> Restore product
          </ActionButton>
        ) : (
          <ActionButton
            variant="destructive"
            action={deleteAction}
            onDone={() => router.push("/admin/products")}
            confirm={{
              title: hasOrders ? "Archive this product?" : "Delete this product?",
              description: hasOrders ? "It will be hidden from the store and kept for order history." : "This cannot be undone. Images, lens options and reviews for this product are removed.",
              confirmLabel: hasOrders ? "Archive" : "Delete permanently",
              destructive: true,
            }}
          >
            <Trash2 /> {hasOrders ? "Archive product" : "Delete product"}
          </ActionButton>
        )}
      </div>
    </Card>
  );
}
