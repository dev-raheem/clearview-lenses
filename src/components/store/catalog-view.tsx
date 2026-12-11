import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import { filterProducts, getActiveCatalog, LENS_TYPE_LABELS, parseFilters, SORT_OPTIONS, type CatalogProduct, type ProductFilters } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { ProductCard } from "./product-card";
import { Stagger, StaggerItem } from "@/components/shared/reveal";
import { CatalogSidebar, CatalogToolbar, type Facet } from "./catalog-filters";

type SearchParams = Record<string, string | string[] | undefined>;

function buildFacets(catalog: CatalogProduct[], lock: { brand?: string; category?: string }): Facet[] {
  const count = <T,>(items: T[], key: (p: CatalogProduct) => T[]) => {
    const m = new Map<T, number>();
    for (const p of catalog) for (const k of new Set(key(p))) m.set(k, (m.get(k) ?? 0) + 1);
    return items.map((i) => m.get(i) ?? 0);
  };
  const brands = Array.from(new Map(catalog.map((p) => [p.brand.slug, p.brand.name])).entries());
  const categories = Array.from(new Map(catalog.flatMap((p) => p.categories.map((c) => [c.slug, c.name] as const))).entries());
  const types = Object.keys(LENS_TYPE_LABELS) as (keyof typeof LENS_TYPE_LABELS)[];
  const optionMap = (kind: "INDEX" | "COATING") =>
    Array.from(new Map(catalog.flatMap((p) => p.options.filter((o) => o.kind === kind).map((o) => [o.code, { name: o.name, sort: o.sortOrder }] as const))).entries()).sort(
      (a, b) => a[1].sort - b[1].sort,
    );

  const indexes = optionMap("INDEX");
  const coatings = optionMap("COATING");
  const brandCounts = count(
    brands.map(([s]) => s),
    (p) => [p.brand.slug],
  );
  const categoryCounts = count(
    categories.map(([s]) => s),
    (p) => p.categories.map((c) => c.slug),
  );
  const typeCounts = count(types, (p) => [p.lensType]);
  const indexCounts = count(
    indexes.map(([c]) => c),
    (p) => p.options.filter((o) => o.kind === "INDEX").map((o) => o.code),
  );
  const coatingCounts = count(
    coatings.map(([c]) => c),
    (p) => p.options.filter((o) => o.kind === "COATING").map((o) => o.code),
  );

  const facets: Facet[] = [
    { key: "type", title: "Lens type", options: types.map((t, i) => ({ value: t, label: LENS_TYPE_LABELS[t], count: typeCounts[i]! })).filter((o) => o.count > 0) },
    { key: "brand", title: "Brand", options: brands.map(([s, n], i) => ({ value: s, label: n, count: brandCounts[i]! })) },
    { key: "category", title: "Category", options: categories.map(([s, n], i) => ({ value: s, label: n, count: categoryCounts[i]! })) },
    { key: "index", title: "Lens index", options: indexes.map(([c, v], i) => ({ value: c, label: v.name, count: indexCounts[i]! })) },
    { key: "coating", title: "Coating", options: coatings.map(([c, v], i) => ({ value: c, label: v.name, count: coatingCounts[i]! })) },
  ];
  return facets.filter((f) => !(f.key === "brand" && lock.brand) && !(f.key === "category" && lock.category));
}

function pageHref(basePath: string, sp: SearchParams, page: number) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") p.set(k, v);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export async function CatalogResults({ searchParams, basePath, lock = {} }: { searchParams: Promise<SearchParams>; basePath: string; lock?: { brand?: string; category?: string } }) {
  const [sp, catalog] = await Promise.all([searchParams, getActiveCatalog()]);
  const scoped = catalog.filter((p) => (!lock.brand || p.brand.slug === lock.brand) && (!lock.category || p.categories.some((c) => c.slug === lock.category)));
  const filters: ProductFilters = parseFilters(sp);
  if (lock.brand) filters.brand = [lock.brand];
  if (lock.category) filters.category = [lock.category];
  const result = filterProducts(scoped, filters);
  const facets = buildFacets(scoped, lock);

  return (
    <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
      <CatalogSidebar facets={facets} />
      <div>
        <CatalogToolbar facets={facets} sortOptions={SORT_OPTIONS} total={result.total} />
        {result.items.length === 0 ? (
          <EmptyState
            className="mt-10"
            icon={<SearchX className="size-6" />}
            title="No lenses match your filters"
            description="Try removing a filter or searching for something else. Our experts can also help you choose."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild variant="outline">
                  <Link href={basePath}>Clear filters</Link>
                </Button>
                <Button asChild>
                  <Link href="/lens-finder">Use the lens finder</Link>
                </Button>
              </div>
            }
          />
        ) : (
          <Stagger as="ul" className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3 xl:gap-5">
            {result.items.map((p, i) => (
              <StaggerItem as="li" key={p.id} className="flex">
                <div className="flex w-full">
                  <ProductCard product={p} priority={i < 3} />
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        )}
        {result.pageCount > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-1.5">
            <PageLink href={pageHref(basePath, sp, result.page - 1)} disabled={result.page <= 1} label="Previous page">
              <ChevronLeft className="size-4" />
            </PageLink>
            {Array.from({ length: result.pageCount }, (_, i) => i + 1).map((n) => (
              <PageLink key={n} href={pageHref(basePath, sp, n)} active={n === result.page} label={`Page ${n}`}>
                {n}
              </PageLink>
            ))}
            <PageLink href={pageHref(basePath, sp, result.page + 1)} disabled={result.page >= result.pageCount} label="Next page">
              <ChevronRight className="size-4" />
            </PageLink>
          </nav>
        )}
      </div>
    </div>
  );
}

function PageLink({ href, children, active, disabled, label }: { href: string; children: React.ReactNode; active?: boolean; disabled?: boolean; label: string }) {
  const cls = cn(
    "flex size-10 items-center justify-center rounded-full border text-sm font-semibold transition",
    active ? "border-ink bg-ink text-white" : "border-line text-ink hover:border-ink",
    disabled && "pointer-events-none opacity-40",
  );
  if (disabled)
    return (
      <span className={cls} aria-hidden>
        {children}
      </span>
    );
  return (
    <Link href={href} className={cls} aria-label={label} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  );
}

export function CatalogSkeleton() {
  return (
    <div className="grid gap-10 lg:grid-cols-[240px_1fr]" aria-busy="true" aria-label="Loading lenses">
      <div className="hidden space-y-4 lg:block">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-6" />
        ))}
      </div>
      <div>
        <Skeleton className="h-10" />
        <div className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-[380px] rounded-[var(--radius-lg)]" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  description,
  image = "/images/photos/frames-wall.jpg",
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string | null;
  /** Background photo, shown faded on the right. Pass null for none. */
  image?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-ink text-white">
      {image && !image.endsWith(".svg") && (
        <div aria-hidden className="absolute inset-y-0 right-0 w-full md:w-3/5">
          <Image src={image} alt="" fill preload sizes="(min-width: 768px) 60vw, 100vw" className="animate-ken-burns object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#101010] via-[#101010]/80 to-[#101010]/30" />
        </div>
      )}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_90%_at_90%_10%,rgba(216,180,90,0.14),transparent_70%)]" />
      <div className="container-page relative py-12 sm:py-16">
        {eyebrow && <p className="eyebrow animate-fade-up text-gold">{eyebrow}</p>}
        <h1 className="mt-3 max-w-3xl animate-fade-up text-3xl font-extrabold text-white [animation-delay:80ms] sm:text-[44px] sm:leading-[1.1]">{title}</h1>
        {description && <p className="mt-4 max-w-2xl animate-fade-up text-[15px] leading-relaxed text-white/70 [animation-delay:160ms] sm:text-base">{description}</p>}
        {children}
      </div>
    </section>
  );
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-xs text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, i) => (
          <li key={item.label} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-3" />}
            {item.href ? (
              <Link href={item.href} className="hover:text-ink">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
