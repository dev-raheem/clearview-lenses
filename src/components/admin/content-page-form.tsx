"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { SubmitButton, useFormAction } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/misc";
import { Checkbox, Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";
import { slugify } from "@/lib/utils";

type PageFormAction = (prev: ActionResult<{ id: string }> | null, fd: FormData) => Promise<ActionResult<{ id: string }>>;

export type PageFormValues = {
  slug: string;
  title: string;
  body: string;
  seoTitle: string | null;
  seoDescription: string | null;
  isPublished: boolean;
};

const MARKDOWN_HINT = [
  ["## Heading", "Section heading"],
  ["### Subheading", "Smaller heading"],
  ["**bold**  *italic*", "Emphasis"],
  ["- item", "Bulleted list"],
  ["1. item", "Numbered list"],
  ["[text](/lenses)", "Link"],
  ["(blank line)", "New paragraph"],
] as const;

export function PageForm({ action, initial, reservedSlugs, mode }: { action: PageFormAction; initial?: PageFormValues; reservedSlugs: readonly string[]; mode: "create" | "edit" }) {
  const router = useRouter();
  const [title, setTitle] = React.useState(initial?.title ?? "");
  const [slug, setSlug] = React.useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = React.useState(mode === "edit");
  const [seoTitle, setSeoTitle] = React.useState(initial?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = React.useState(initial?.seoDescription ?? "");
  const { formAction, fieldError } = useFormAction(action, {
    onSuccess: (res) => {
      if (mode === "create" && res.ok && res.data?.id) router.replace(`/admin/pages/${res.data.id}`);
    },
  });

  const effectiveSlug = slugTouched ? slug : slugify(title);
  const renamingReserved = mode === "edit" && initial && reservedSlugs.includes(initial.slug) && effectiveSlug !== initial.slug;

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card className="space-y-5 p-5">
          <Field label="Title" name="title" error={fieldError("title")} required>
            {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />}
          </Field>
          <Field label="URL slug" name="slug" error={fieldError("slug")} hint="Lowercase letters, numbers and hyphens." required>
            {(p) => (
              <Input
                {...p}
                value={effectiveSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                maxLength={80}
                className="font-mono"
              />
            )}
          </Field>
          {renamingReserved && (
            <FormAlert tone="warning">
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                The storefront links to <span className="font-mono">/{initial.slug}</span> from the footer and other pages. Changing this slug will break those links.
              </span>
            </FormAlert>
          )}
          <Field label="Content (Markdown)" name="body" error={fieldError("body")} required>
            {(p) => <Textarea {...p} defaultValue={initial?.body ?? ""} rows={22} maxLength={50_000} className="font-mono text-[13.5px] leading-6" />}
          </Field>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Publishing" />
          <div className="space-y-4 p-5">
            <Checkbox name="isPublished" defaultChecked={initial?.isPublished ?? false} label="Published – visible on the storefront" />
            <div className="flex flex-wrap gap-2">
              <SubmitButton>{mode === "create" ? "Create page" : "Save changes"}</SubmitButton>
              <Button type="button" variant="outline" onClick={() => router.push("/admin/pages")}>
                Cancel
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Search engines" description="Leave empty to use the page title." />
          <div className="space-y-4 p-5">
            <Field label="SEO title" name="seoTitle" error={fieldError("seoTitle")} hint={`${seoTitle.length}/70`}>
              {(p) => <Input {...p} value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} maxLength={70} />}
            </Field>
            <Field label="Meta description" name="seoDescription" error={fieldError("seoDescription")} hint={`${seoDescription.length}/170`}>
              {(p) => <Textarea {...p} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} maxLength={170} rows={3} />}
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Formatting help" />
          <dl className="divide-y divide-line px-5 py-2 text-[13px]">
            {MARKDOWN_HINT.map(([syntax, meaning]) => (
              <div key={syntax} className="flex items-center justify-between gap-3 py-2">
                <dt className="font-mono text-ink">{syntax}</dt>
                <dd className="text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
          <p className="px-5 pb-4 text-[12.5px] text-muted">HTML is not rendered. Keep legal text accurate and reviewed.</p>
        </Card>
      </div>
    </form>
  );
}
