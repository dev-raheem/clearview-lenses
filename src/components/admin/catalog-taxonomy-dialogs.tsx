"use client";

import { ImageUploader, SubmitButton } from "@/components/admin/client";
import { CatalogFormDialog, NameSlugFields, useCatalogForm } from "@/components/admin/catalog-shared";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FieldError, Input, Label, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";

type SaveAction = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export type CategoryDefaults = {
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  seoTitle: string;
  seoDescription: string;
};

export function CategoryDialog({ action, category }: { action: SaveAction; category?: CategoryDefaults & { id: string } }) {
  return (
    <CatalogFormDialog mode={category ? "edit" : "create"} title={category ? `Edit ${category.name}` : "Add category"} triggerLabel={category ? `Edit ${category.name}` : "Add category"}>
      {(close) => <CategoryForm action={action} defaults={category} onSaved={close} />}
    </CatalogFormDialog>
  );
}

function CategoryForm({ action, defaults, onSaved }: { action: SaveAction; defaults?: CategoryDefaults; onSaved: () => void }) {
  const { onSubmit, pending, fieldError } = useCatalogForm(action, { onSuccess: onSaved });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <NameSlugFields defaultName={defaults?.name} defaultSlug={defaults?.slug} nameError={fieldError("name")} slugError={fieldError("slug")} />
      <Field label="Description" name="description" error={fieldError("description")} className="sm:col-span-2">
        {(p) => <Textarea {...p} defaultValue={defaults?.description ?? ""} maxLength={500} rows={3} className="min-h-0" />}
      </Field>
      <div className="sm:col-span-2">
        <Label>Image</Label>
        <ImageUploader name="imageUrl" multiple={false} scope="content" initial={defaults?.imageUrl ? [defaults.imageUrl] : []} />
        <FieldError>{fieldError("imageUrl")}</FieldError>
      </div>
      <Field label="Sort order" name="sortOrder" error={fieldError("sortOrder")} hint="Lower numbers appear first">
        {(p) => <Input {...p} type="number" min={0} max={9999} step={1} defaultValue={defaults?.sortOrder ?? 0} />}
      </Field>
      <div className="flex items-end pb-3">
        <Checkbox name="isActive" defaultChecked={defaults?.isActive ?? true} label="Active (shown in the store)" />
      </div>
      <Field label="SEO title" name="seoTitle" error={fieldError("seoTitle")} className="sm:col-span-2">
        {(p) => <Input {...p} defaultValue={defaults?.seoTitle ?? ""} maxLength={120} />}
      </Field>
      <Field label="SEO description" name="seoDescription" error={fieldError("seoDescription")} className="sm:col-span-2">
        {(p) => <Textarea {...p} defaultValue={defaults?.seoDescription ?? ""} maxLength={300} rows={2} className="min-h-0" />}
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onSaved}>
          Cancel
        </Button>
        <SubmitButton loading={pending}>{defaults ? "Save category" : "Create category"}</SubmitButton>
      </div>
    </form>
  );
}

export type BrandDefaults = {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
};

export function BrandDialog({ action, brand }: { action: SaveAction; brand?: BrandDefaults & { id: string } }) {
  return (
    <CatalogFormDialog mode={brand ? "edit" : "create"} title={brand ? `Edit ${brand.name}` : "Add brand"} triggerLabel={brand ? `Edit ${brand.name}` : "Add brand"}>
      {(close) => <BrandForm action={action} defaults={brand} onSaved={close} />}
    </CatalogFormDialog>
  );
}

function BrandForm({ action, defaults, onSaved }: { action: SaveAction; defaults?: BrandDefaults; onSaved: () => void }) {
  const { onSubmit, pending, fieldError } = useCatalogForm(action, { onSuccess: onSaved });
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <NameSlugFields defaultName={defaults?.name} defaultSlug={defaults?.slug} nameError={fieldError("name")} slugError={fieldError("slug")} />
      <Field label="Tagline" name="tagline" error={fieldError("tagline")} className="sm:col-span-2" hint="Short line shown on the brand card">
        {(p) => <Input {...p} defaultValue={defaults?.tagline ?? ""} maxLength={120} />}
      </Field>
      <Field label="Description" name="description" error={fieldError("description")} className="sm:col-span-2">
        {(p) => <Textarea {...p} defaultValue={defaults?.description ?? ""} maxLength={1000} rows={3} className="min-h-0" />}
      </Field>
      <div>
        <Label>Logo</Label>
        <ImageUploader name="logoUrl" multiple={false} scope="content" initial={defaults?.logoUrl ? [defaults.logoUrl] : []} />
        <FieldError>{fieldError("logoUrl")}</FieldError>
      </div>
      <div>
        <Label>Card image</Label>
        <ImageUploader name="imageUrl" multiple={false} scope="content" initial={defaults?.imageUrl ? [defaults.imageUrl] : []} />
        <FieldError>{fieldError("imageUrl")}</FieldError>
      </div>
      <Field label="Sort order" name="sortOrder" error={fieldError("sortOrder")} hint="Lower numbers appear first">
        {(p) => <Input {...p} type="number" min={0} max={9999} step={1} defaultValue={defaults?.sortOrder ?? 0} />}
      </Field>
      <div className="flex items-end pb-3">
        <Checkbox name="isActive" defaultChecked={defaults?.isActive ?? true} label="Active (shown in the store)" />
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="outline" onClick={onSaved}>
          Cancel
        </Button>
        <SubmitButton loading={pending}>{defaults ? "Save brand" : "Create brand"}</SubmitButton>
      </div>
    </form>
  );
}
