import Image from "next/image";
import { Glasses } from "lucide-react";
import { cn } from "@/lib/utils";

/** Product thumbnail. Only paths allowed by next.config `images.localPatterns` go through the optimizer. */
export function Thumb({ src, className }: { src: string | null | undefined; className?: string }) {
  const optimizable = Boolean(src && (src.startsWith("/images/") || src.startsWith("/media/")));
  return (
    <span className={cn("relative flex shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-md)] border border-line bg-cream", className)}>
      {src ? <Image src={src} alt="" fill sizes="64px" unoptimized={!optimizable} className="object-cover" /> : <Glasses className="size-6 text-gold-deep" aria-hidden />}
    </span>
  );
}
