import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Star } from "lucide-react";
import { formatINR } from "@/lib/money";
import { cn, imageFit } from "@/lib/utils";
import { LENS_TYPE_LABELS, STOCK_LABELS, type CatalogProduct } from "@/lib/services/catalog";

export function Stars({ value, className, size = "sm" }: { value: number; className?: string; size?: "sm" | "md" }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value.toFixed(1)} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(size === "sm" ? "size-3.5" : "size-4.5", i <= Math.round(value) ? "fill-gold text-gold" : "fill-line text-line")} />
      ))}
    </span>
  );
}

export function ProductCard({ product, priority = false }: { product: CatalogProduct; priority?: boolean }) {
  const image = product.images[0];
  const onSale = product.salePrice !== null && product.salePrice < product.regularPrice;
  const compareFrom = onSale ? product.fromPrice + (product.regularPrice - product.salePrice!) : null;
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-white transition duration-300 hover:-translate-y-1 hover:border-gold/50 hover:shadow-lift">
      <div className="relative aspect-[4/3] overflow-hidden bg-cream">
        {image ? (
          <Image
            src={image.url}
            alt={image.alt ?? product.name}
            fill
            sizes="(min-width: 1280px) 300px, (min-width: 768px) 33vw, 50vw"
            className={cn(imageFit(image.url, "p-6"), "transition duration-700 ease-[var(--ease-out-soft)] group-hover:scale-[1.06]")}
            preload={priority}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted">No image</div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-ink px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white">{product.brand.name}</span>
          {onSale && <span className="rounded-full bg-gold px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-ink">Sale</span>}
        </div>
        {product.stockStatus === "OUT_OF_STOCK" && (
          <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-danger">{STOCK_LABELS.OUT_OF_STOCK}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-gold-deep">{LENS_TYPE_LABELS[product.lensType]}</p>
        <h3 className="mt-1.5 font-display text-[15.5px] font-bold leading-snug text-ink sm:text-base">
          <Link href={`/lenses/${product.slug}`} className="after:absolute after:inset-0">
            {product.name}
          </Link>
        </h3>
        {product.shortDescription && <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-muted">{product.shortDescription}</p>}
        {product.rating.count > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
            <Stars value={product.rating.average} /> <span>({product.rating.count})</span>
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="text-[11px] text-muted">From</p>
            <p className="flex items-baseline gap-2">
              <span className="font-display text-lg font-bold text-ink">{formatINR(product.fromPrice)}</span>
              {compareFrom && <s className="text-xs text-muted">{formatINR(compareFrom)}</s>}
            </p>
            <p className="text-[10.5px] text-muted">per pair</p>
          </div>
          <span className="flex size-10 items-center justify-center rounded-full border border-line text-ink transition group-hover:border-ink group-hover:bg-ink group-hover:text-gold" aria-hidden>
            <ArrowUpRight className="size-4.5" />
          </span>
        </div>
      </div>
    </article>
  );
}
