"use client";

import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import { ImageUploader, SubmitButton, useFormAction } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Label } from "@/components/ui/form";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import type { ActionResult } from "@/lib/actions/result";

type FormActionFn = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

export type BannerFormValues = {
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  linkLabel: string | null;
  isActive: boolean;
  sortOrder: number;
  /** "YYYY-MM-DDTHH:mm" in store time (IST), formatted on the server. */
  startsAt: string;
  endsAt: string;
};

function BannerFields({ initial, fieldError, idPrefix }: { initial?: BannerFormValues; fieldError: (n: string) => string | undefined; idPrefix: string }) {
  const f = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="space-y-4">
      <Field label="Title" name={f("title")} error={fieldError("title")} required>
        {(p) => <Input {...p} name="title" defaultValue={initial?.title} maxLength={120} required />}
      </Field>
      <Field label="Subtitle" name={f("subtitle")} error={fieldError("subtitle")}>
        {(p) => <Input {...p} name="subtitle" defaultValue={initial?.subtitle ?? ""} maxLength={200} />}
      </Field>
      <div>
        <Label>Image</Label>
        <ImageUploader name="image" initial={initial?.imageUrl ? [initial.imageUrl] : []} multiple={false} scope="content" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Button link" name={f("linkUrl")} error={fieldError("linkUrl")} hint="/lenses or https://…">
          {(p) => <Input {...p} name="linkUrl" defaultValue={initial?.linkUrl ?? ""} maxLength={300} />}
        </Field>
        <Field label="Button label" name={f("linkLabel")} error={fieldError("linkLabel")}>
          {(p) => <Input {...p} name="linkLabel" defaultValue={initial?.linkLabel ?? ""} maxLength={40} />}
        </Field>
        <Field label="Starts (IST)" name={f("startsAt")} error={fieldError("startsAt")} hint="Leave empty to start now">
          {(p) => <Input {...p} name="startsAt" type="datetime-local" defaultValue={initial?.startsAt ?? ""} />}
        </Field>
        <Field label="Ends (IST)" name={f("endsAt")} error={fieldError("endsAt")} hint="Leave empty to run indefinitely">
          {(p) => <Input {...p} name="endsAt" type="datetime-local" defaultValue={initial?.endsAt ?? ""} />}
        </Field>
        <Field label="Sort order" name={f("sortOrder")} error={fieldError("sortOrder")} hint="Lower numbers show first">
          {(p) => <Input {...p} name="sortOrder" type="number" min={0} max={9999} step={1} defaultValue={initial?.sortOrder ?? 0} />}
        </Field>
        <div className="flex items-end pb-3">
          <Checkbox name="isActive" defaultChecked={initial?.isActive ?? true} label="Active" />
        </div>
      </div>
    </div>
  );
}

/** Create (no `initial`) or edit a banner in a dialog. */
export function BannerDialog({ action, initial, idPrefix }: { action: FormActionFn; initial?: BannerFormValues; idPrefix: string }) {
  const [open, setOpen] = React.useState(false);
  const { formAction, fieldError } = useFormAction(action, { onSuccess: () => setOpen(false) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {initial ? (
          <Button variant="outline" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button>
            <Plus /> Add banner
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={initial ? "Edit banner" : "New banner"} description="Banners appear on the homepage while active and within their schedule." className="max-w-2xl">
        <form action={formAction} className="space-y-5">
          <BannerFields initial={initial} fieldError={fieldError} idPrefix={idPrefix} />
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <SubmitButton>{initial ? "Save banner" : "Create banner"}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
