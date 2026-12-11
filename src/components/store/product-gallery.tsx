"use client";

import * as React from "react";
import Image from "next/image";
import { cn, imageFit } from "@/lib/utils";

export function ProductGallery({ images, name }: { images: { url: string; alt: string | null }[]; name: string }) {
  const [active, setActive] = React.useState(0);
  const current = images[active] ?? images[0];
  if (!current) {
    return <div className="flex aspect-square items-center justify-center rounded-[var(--radius-xl)] bg-cream text-sm text-muted">No image available</div>;
  }
  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-[var(--radius-xl)] border border-line bg-cream">
        <Image src={current.url} alt={current.alt ?? name} fill preload fetchPriority="high" sizes="(min-width: 1024px) 50vw, 100vw" className={cn(imageFit(current.url, "p-8"), "transition duration-700 hover:scale-[1.03]")} />
      </div>
      {images.length > 1 && (
        <div className="flex gap-2.5 overflow-x-auto" role="tablist" aria-label="Product images">
          {images.map((img, i) => (
            <button
              key={img.url + i}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Show image ${i + 1}`}
              onClick={() => setActive(i)}
              className={cn("relative size-20 shrink-0 overflow-hidden rounded-[var(--radius-md)] border bg-cream transition", i === active ? "border-ink" : "border-line hover:border-line-strong")}
            >
              <Image src={img.url} alt="" fill sizes="80px" className={imageFit(img.url, "p-2")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
