"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { ArrowRight, Menu, MessageCircle, Phone, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { SheetContent, Dialog, DialogContent } from "@/components/ui/overlay";
import { Input } from "@/components/ui/form";
import { Logo } from "./logo";

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/lenses", label: "Power Lenses" },
  { href: "/brands/zeiss", label: "ZEISS" },
  { href: "/brands/essilor", label: "Essilor" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/about", label: "About Us" },
  { href: "/help", label: "Help" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/lenses") return pathname === "/lenses" || (pathname.startsWith("/lenses/") && !pathname.startsWith("/brands"));
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** "About Us" is only linked once the About page has been published in the admin panel. */
function navLinks(showAbout: boolean) {
  return showAbout ? NAV_LINKS : NAV_LINKS.filter((l) => l.href !== "/about");
}

export function DesktopNav({ showAbout }: { showAbout: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex items-center gap-0.5 xl:gap-2">
        {navLinks(showAbout).map((l) => {
          const active = isActive(pathname, l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative whitespace-nowrap px-2 py-2 text-[12px] font-semibold uppercase tracking-[0.08em] transition-colors xl:px-3 xl:text-[12.5px] xl:tracking-[0.12em]",
                  active ? "text-gold" : "text-white/75 hover:text-white",
                )}
              >
                {l.label}
                <span
                  className={cn("absolute inset-x-2 -bottom-0.5 h-px origin-left bg-gold transition-transform duration-300 xl:inset-x-3", active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100")}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SearchButton() {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const suggestions = ["Progressive", "Blue protection", "ZEISS", "1.67 extra thin", "Photochromic"];

  function go(q: string) {
    setOpen(false);
    router.push(`/lenses?q=${encodeURIComponent(q.trim())}`);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full p-2.5 text-white/80 transition hover:bg-white/10 hover:text-white" aria-label="Search lenses">
        <Search className="size-[19px]" />
      </button>
      <DialogContent title="Search lenses" description="Search by lens type, brand, index or coating." className="max-w-xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("q") ?? "");
            if (q.trim()) go(q);
          }}
          role="search"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input name="q" autoFocus placeholder="e.g. progressive blue protection" className="h-12 pl-10" aria-label="Search" />
          </div>
        </form>
        <div className="mt-5">
          <p className="eyebrow mb-3 text-muted">Popular searches</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button key={s} type="button" onClick={() => go(s)} className="rounded-full border border-line px-3.5 py-1.5 text-[13px] text-ink-3 transition hover:border-ink hover:text-ink">
                {s}
              </button>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function MobileMenu({ businessName, phone, whatsappUrl, showAbout }: { businessName: string; phone: string; whatsappUrl: string | null; showAbout: boolean }) {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger className="rounded-full p-2.5 text-white/85 hover:bg-white/10 lg:hidden" aria-label="Open menu">
        <Menu className="size-5" />
      </D.Trigger>
      <SheetContent side="left" title="Menu" className="bg-ink text-white">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <Logo name={businessName} />
          <D.Close className="rounded-full p-2 text-white/70 hover:bg-white/10" aria-label="Close menu">
            <X className="size-5" />
          </D.Close>
        </div>
        <nav aria-label="Mobile" className="flex-1 px-3 py-4">
          <ul className="space-y-1">
            {navLinks(showAbout).map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={close}
                  className={cn(
                    "flex items-center justify-between rounded-[var(--radius-md)] px-3 py-3 text-[15px] font-medium",
                    isActive(pathname, l.href) ? "bg-white/[0.07] text-gold" : "text-white/85 hover:bg-white/5",
                  )}
                >
                  {l.label}
                  <ArrowRight className="size-4 opacity-40" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 space-y-1 border-t border-white/10 pt-5">
            {[
              ["/lens-finder", "Lens finder"],
              ["/upload-prescription", "Upload prescription"],
              ["/track-order", "Track order"],
              ["/account", "My account"],
            ].map(([href, label]) => (
              <Link key={href} href={href} onClick={close} className="block rounded-[var(--radius-md)] px-3 py-2.5 text-sm text-white/65 hover:bg-white/5 hover:text-white">
                {label}
              </Link>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between rounded-[var(--radius-md)] border border-white/10 px-3 py-1.5 sm:hidden">
            <span className="text-sm text-white/70">Light / dark mode</span>
            <ThemeToggle />
          </div>
        </nav>
        <div className="space-y-2 border-t border-white/10 p-5">
          {whatsappUrl && (
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-gold text-sm font-semibold text-ink">
              <MessageCircle className="size-4" /> Chat on WhatsApp
            </a>
          )}
          {phone && (
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="flex h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-white/20 text-sm font-semibold text-white">
              <Phone className="size-4" /> Call {phone}
            </a>
          )}
        </div>
      </SheetContent>
    </D.Root>
  );
}
