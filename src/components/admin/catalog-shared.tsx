"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFormAction } from "@/components/admin/client";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, NativeSelect } from "@/components/ui/form";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import type { ActionResult } from "@/lib/actions/result";
import { slugify } from "@/lib/utils";

/**
 * Like useFormAction, but submits via onSubmit inside a transition so React does not reset the
 * (uncontrolled) form after the action — a failed validation keeps everything the admin typed.
 */
export function useCatalogForm<T = undefined>(
  action: (prev: ActionResult<T> | null, formData: FormData) => Promise<ActionResult<T>>,
  opts: { successMessage?: string; onSuccess?: (res: ActionResult<T>) => void } = {},
) {
  const { state, formAction, pending, fieldError } = useFormAction<T>(action, opts);
  const [, start] = React.useTransition();
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(() => formAction(fd));
  };
  return { state, onSubmit, pending, fieldError };
}

/** Name + slug inputs: the slug follows the name until it is edited by hand. */
export function NameSlugFields({
  defaultName = "",
  defaultSlug = "",
  nameLabel = "Name",
  nameError,
  slugError,
  slugHint,
}: {
  defaultName?: string;
  defaultSlug?: string;
  nameLabel?: string;
  nameError?: string;
  slugError?: string;
  slugHint?: string;
}) {
  const [name, setName] = React.useState(defaultName);
  const [slug, setSlug] = React.useState(defaultSlug);
  const [locked, setLocked] = React.useState(defaultSlug !== "" && defaultSlug !== slugify(defaultName));
  return (
    <>
      <Field label={nameLabel} name="name" error={nameError} required>
        {(p) => (
          <Input
            {...p}
            value={name}
            maxLength={160}
            onChange={(e) => {
              setName(e.target.value);
              if (!locked) setSlug(slugify(e.target.value));
            }}
          />
        )}
      </Field>
      <Field label="URL slug" name="slug" error={slugError} hint={slugHint ?? "Lowercase letters, numbers and hyphens. Changing it changes the public URL."} required>
        {(p) => (
          <Input
            {...p}
            value={slug}
            maxLength={80}
            onChange={(e) => {
              setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"));
              setLocked(e.target.value !== "");
            }}
          />
        )}
      </Field>
    </>
  );
}

/** "₹" prefixed numeric input (value in rupees; the server converts to paise). */
export function RupeeInput(props: React.ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted">₹</span>
      <Input inputMode="decimal" {...props} className="pl-8" />
    </div>
  );
}

/** Paise → rupee string for form defaults ("" when null). */
export function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  const r = paise / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

/** URL-driven sort select for admin lists (wrap in Suspense: it reads search params). */
export function SortSelect({ options, defaultValue }: { options: { value: string; label: string }[]; defaultValue: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, start] = React.useTransition();
  return (
    <div className="sm:w-52">
      <NativeSelect
        aria-label="Sort by"
        value={params.get("sort") ?? defaultValue}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          if (e.target.value === defaultValue) next.delete("sort");
          else next.set("sort", e.target.value);
          next.delete("page");
          start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`));
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Dialog with its own "Add …" / edit trigger; children receive a close() callback for onSuccess. */
export function CatalogFormDialog({
  title,
  description,
  mode,
  triggerLabel,
  className,
  children,
}: {
  title: string;
  description?: string;
  mode: "create" | "edit";
  triggerLabel: string;
  className?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button size="sm">
            <Plus /> {triggerLabel}
          </Button>
        ) : (
          <Button size="icon-sm" variant="ghost" aria-label={triggerLabel} title={triggerLabel}>
            <Pencil />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={title} description={description} className={className ?? "max-w-2xl"}>
        {open && children(() => setOpen(false))}
      </DialogContent>
    </Dialog>
  );
}
