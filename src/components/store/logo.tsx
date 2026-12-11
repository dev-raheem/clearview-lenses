import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-9", className)} aria-hidden>
      <defs>
        <linearGradient id="cv-lens" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="none" stroke="#D8B45A" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="12" fill="url(#cv-lens)" fillOpacity="0.12" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.4" />
      <path d="M13.5 16.5a8 8 0 0 1 6-4.4" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="20" cy="20" r="2.2" fill="#D8B45A" />
    </svg>
  );
}

export function Logo({ name = "ClearView Lenses", className, tone = "light" }: { name?: string; className?: string; tone?: "light" | "dark" }) {
  const [first, ...rest] = name.split(" ");
  return (
    <Link href="/" className={cn("group inline-flex items-center gap-2 min-[400px]:gap-2.5", className)} aria-label={`${name} – home`}>
      <LogoMark className={tone === "dark" ? "[&_circle:nth-child(3)]:stroke-ink" : undefined} />
      <span className="leading-none">
        <span className={cn("block font-display text-[15px] font-extrabold tracking-[0.12em] min-[400px]:text-[17px] min-[400px]:tracking-[0.16em]", tone === "light" ? "text-white" : "text-ink")}>{first?.toUpperCase()}</span>
        <span className="mt-1 block text-[9px] font-medium tracking-[0.36em] text-gold min-[400px]:text-[10px] min-[400px]:tracking-[0.42em]">{rest.join(" ").toUpperCase() || "LENSES"}</span>
      </span>
    </Link>
  );
}
