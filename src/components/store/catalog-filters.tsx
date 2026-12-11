"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { SheetContent } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";

export type Facet = { key: "brand" | "category" | "type" | "index" | "coating"; title: string; options: { value: string; label: string; count: number }[] };

type Props = {
  facets: Facet[];
  sortOptions: Record<string, string>;
  total: number;
};

function useFilterNav() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, start] = React.useTransition();
  // Controls reflect a change immediately, while the filtered results are still loading.
  const [optimisticQuery, setOptimisticQuery] = React.useOptimistic(searchParams.toString());
  const params = React.useMemo(() => new URLSearchParams(optimisticQuery), [optimisticQuery]);

  const update = React.useCallback(
    (mutate: (p: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString());
      mutate(next);
      next.delete("page");
      const qs = next.toString();
      start(() => {
        setOptimisticQuery(qs);
        router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      });
    },
    [params, pathname, router, setOptimisticQuery],
  );
  return { params, update, pending };
}

function selected(params: URLSearchParams, key: string): string[] {
  return (params.get(key) ?? "").split(",").filter(Boolean);
}

function FacetGroups({ facets }: { facets: Facet[] }) {
  const { params, update } = useFilterNav();
  const [min, setMin] = React.useState(params.get("min") ?? "");
  const [max, setMax] = React.useState(params.get("max") ?? "");

  return (
    <div className="space-y-7">
      {facets.map((facet) =>
        facet.options.length === 0 ? null : (
          <fieldset key={facet.key}>
            <legend className="eyebrow mb-3 text-ink">{facet.title}</legend>
            <ul className="space-y-1.5">
              {facet.options.map((o) => {
                const values = selected(params, facet.key);
                const checked = values.includes(o.value);
                return (
                  <li key={o.value}>
                    <label className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm transition hover:bg-cream", o.count === 0 && !checked && "opacity-45")}>
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          className="size-4 rounded border-line-strong accent-[var(--color-ink)]"
                          checked={checked}
                          onChange={() =>
                            update((p) => {
                              const next = checked ? values.filter((v) => v !== o.value) : [...values, o.value];
                              if (next.length) p.set(facet.key, next.join(","));
                              else p.delete(facet.key);
                            })
                          }
                        />
                        <span className={checked ? "font-semibold text-ink" : "text-ink-3"}>{o.label}</span>
                      </span>
                      <span className="text-xs text-muted">{o.count}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ),
      )}
      <fieldset>
        <legend className="eyebrow mb-3 text-ink">Price per pair (₹)</legend>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update((p) => {
              const lo = min.trim();
              const hi = max.trim();
              if (lo && Number(lo) >= 0) p.set("min", String(Math.floor(Number(lo))));
              else p.delete("min");
              if (hi && Number(hi) > 0) p.set("max", String(Math.ceil(Number(hi))));
              else p.delete("max");
            });
          }}
        >
          <input value={min} onChange={(e) => setMin(e.target.value)} inputMode="numeric" type="number" min={0} placeholder="Min" aria-label="Minimum price" className="h-10 w-full rounded-[var(--radius-md)] border border-line px-3 text-sm focus:border-ink focus:outline-none" />
          <span className="text-muted">–</span>
          <input value={max} onChange={(e) => setMax(e.target.value)} inputMode="numeric" type="number" min={0} placeholder="Max" aria-label="Maximum price" className="h-10 w-full rounded-[var(--radius-md)] border border-line px-3 text-sm focus:border-ink focus:outline-none" />
          <Button type="submit" size="sm" variant="outline" className="h-10">
            Go
          </Button>
        </form>
      </fieldset>
    </div>
  );
}

export function CatalogToolbar({ facets, sortOptions, total }: Props) {
  const { params, update, pending } = useFilterNav();
  const currentQ = params.get("q") ?? "";
  const activeCount = facets.reduce((n, f) => n + selected(params, f.key).length, 0) + (params.get("min") ? 1 : 0) + (params.get("max") ? 1 : 0);

  return (
    <div className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
      <form
        role="search"
        className="relative w-full sm:max-w-xs"
        onSubmit={(e) => {
          e.preventDefault();
          const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
          update((p) => (q ? p.set("q", q) : p.delete("q")));
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input
          key={currentQ}
          name="q"
          defaultValue={currentQ}
          placeholder="Search lenses"
          aria-label="Search lenses"
          className="h-10 w-full rounded-full border border-line bg-white pl-9 pr-3 text-sm focus:border-ink focus:outline-none"
        />
      </form>
      <div className="flex items-center justify-between gap-3">
        <p className={cn("text-sm text-muted transition", pending && "opacity-50")} aria-live="polite">
          {total} {total === 1 ? "lens" : "lenses"}
        </p>
        <div className="flex items-center gap-2">
          <D.Root>
            <D.Trigger asChild>
              <Button variant="outline" size="sm" className="lg:hidden">
                <SlidersHorizontal /> Filters{activeCount ? ` (${activeCount})` : ""}
              </Button>
            </D.Trigger>
            <SheetContent side="left" title="Filters">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <p className="font-display text-lg font-bold">Filters</p>
                <D.Close className="rounded-full p-2 hover:bg-cream" aria-label="Close filters">
                  <X className="size-5" />
                </D.Close>
              </div>
              <div className="flex-1 overflow-y-auto p-5">
                <FacetGroups facets={facets} />
              </div>
              <div className="border-t border-line p-4">
                <D.Close asChild>
                  <Button className="w-full">Show {total} results</Button>
                </D.Close>
              </div>
            </SheetContent>
          </D.Root>
          <label className="sr-only" htmlFor="sort">
            Sort by
          </label>
          <select
            id="sort"
            value={params.get("sort") ?? "featured"}
            onChange={(e) => update((p) => (e.target.value === "featured" ? p.delete("sort") : p.set("sort", e.target.value)))}
            className="h-9 rounded-full border border-line bg-white px-3 text-sm focus:border-ink focus:outline-none"
          >
            {Object.entries(sortOptions).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

export function CatalogSidebar({ facets }: { facets: Facet[] }) {
  const { params, update } = useFilterNav();
  const hasAny = facets.some((f) => params.get(f.key)) || params.get("min") || params.get("max") || params.get("q");
  return (
    <aside className="hidden lg:block" aria-label="Filters">
      <div className="sticky top-28">
        <div className="mb-5 flex items-center justify-between">
          <p className="font-display text-lg font-bold">Filters</p>
          {hasAny && (
            <button
              type="button"
              onClick={() =>
                update((p) => {
                  for (const f of facets) p.delete(f.key);
                  p.delete("min");
                  p.delete("max");
                  p.delete("q");
                })
              }
              className="text-xs font-semibold text-gold-deep underline-offset-2 hover:underline"
            >
              Clear all
            </button>
          )}
        </div>
        <FacetGroups facets={facets} />
      </div>
    </aside>
  );
}
