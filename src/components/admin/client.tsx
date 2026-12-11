"use client";

import * as React from "react";
import { useActionState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Loader2, Search, Trash2, X } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/form";
import { Dialog, DialogContent, DialogTrigger, DialogClose } from "@/components/ui/overlay";
import type { ActionResult } from "@/lib/actions/result";
import { cn } from "@/lib/utils";

/** useActionState + toast + field errors for forms bound to a Server Action returning ActionResult. */
export function useFormAction<T = undefined>(
  action: (prev: ActionResult<T> | null, formData: FormData) => Promise<ActionResult<T>>,
  opts: { successMessage?: string; onSuccess?: (res: ActionResult<T>) => void } = {},
) {
  const [state, formAction, pending] = useActionState(async (prev: ActionResult<T> | null, fd: FormData) => {
    const res = await action(prev, fd);
    if (res.ok) {
      toast.success(res.message ?? opts.successMessage ?? "Saved");
      opts.onSuccess?.(res);
    } else {
      toast.error(res.error);
    }
    return res;
  }, null);
  const fieldError = (name: string) => (state && !state.ok ? state.fieldErrors?.[name] : undefined);
  return { state, formAction, pending, fieldError };
}

export function SubmitButton({ children, ...props }: ButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} {...props}>
      {children}
    </Button>
  );
}

/** Calls an action (optionally after confirmation) and toasts the result. */
export function ActionButton({
  action,
  confirm,
  successMessage,
  children,
  onDone,
  ...props
}: Omit<ButtonProps, "onClick" | "action"> & {
  action: () => Promise<ActionResult<unknown>>;
  confirm?: { title: string; description?: string; confirmLabel?: string; destructive?: boolean };
  successMessage?: string;
  onDone?: () => void;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const run = () =>
    start(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(res.message ?? successMessage ?? "Done");
        setOpen(false);
        onDone?.();
        router.refresh();
      } else toast.error(res.error);
    });

  if (!confirm) {
    return (
      <Button type="button" loading={pending} onClick={run} {...props}>
        {children}
      </Button>
    );
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" {...props}>
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent title={confirm.title} description={confirm.description}>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant={confirm.destructive ? "destructive" : "primary"} loading={pending} onClick={run}>
            {confirm.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** URL-driven search + select filters for list pages. */
export function FilterBar({
  searchPlaceholder = "Search…",
  filters = [],
  className,
}: {
  searchPlaceholder?: string;
  filters?: { name: string; label: string; options: { value: string; label: string }[] }[];
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = React.useState(params.get("q") ?? "");
  const [, start] = useTransition();

  const update = React.useCallback(
    (patch: Record<string, string>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      next.delete("page");
      start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`));
    },
    [params, pathname, router],
  );

  React.useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) update({ q });
    }, 350);
    return () => clearTimeout(t);
  }, [q, params, update]);

  return (
    <div className={cn("mb-4 flex flex-col gap-2 sm:flex-row sm:items-center", className)}>
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="pl-10" aria-label="Search" />
      </div>
      {filters.map((f) => (
        <div key={f.name} className="sm:w-52">
          <NativeSelect aria-label={f.label} value={params.get(f.name) ?? ""} onChange={(e) => update({ [f.name]: e.target.value })}>
            <option value="">{f.label}: All</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      ))}
    </div>
  );
}

/** Uploads images to /api/admin/media and keeps a list of URLs in a hidden input (JSON). */
export function ImageUploader({ name, initial = [], multiple = true, scope = "products" }: { name: string; initial?: string[]; multiple?: boolean; scope?: "products" | "content" }) {
  const [urls, setUrls] = React.useState<string[]>(initial);
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files).slice(0, multiple ? 8 : 1)) {
        const fd = new FormData();
        fd.set("file", file);
        fd.set("scope", scope);
        const res = await fetch("/api/admin/media", { method: "POST", body: fd });
        const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !json.url) {
          toast.error(json.error ?? "Upload failed");
          continue;
        }
        setUrls((prev) => (multiple ? [...prev, json.url!] : [json.url!]));
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <input type="hidden" name={name} value={JSON.stringify(urls)} />
      <div className="flex flex-wrap gap-3">
        {urls.map((url, i) => (
          <div key={`${url}-${i}`} className="group relative size-24 overflow-hidden rounded-[var(--radius-md)] border border-line bg-cream">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="size-full object-cover" />
            {i === 0 && multiple && <span className="absolute left-1 top-1 rounded bg-ink/80 px-1.5 py-0.5 text-[10px] font-semibold text-gold">Main</span>}
            <button type="button" onClick={() => setUrls((u) => u.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-danger opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100" aria-label="Remove image">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
        {(multiple || urls.length === 0) && (
          <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="flex size-24 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] border border-dashed border-line-strong text-[11px] font-medium text-muted transition hover:border-ink hover:text-ink">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
            {busy ? "Uploading" : "Add image"}
          </button>
        )}
        {!multiple && urls.length > 0 && (
          <button type="button" onClick={() => setUrls([])} className="inline-flex items-center gap-1 self-end text-[12px] text-muted hover:text-danger">
            <X className="size-3.5" /> Clear
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} className="hidden" onChange={(e) => onFiles(e.target.files)} />
      <p className="mt-2 text-[12px] text-muted">JPG, PNG or WebP up to 5 MB.</p>
    </div>
  );
}
