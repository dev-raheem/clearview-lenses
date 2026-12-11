"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Dialog as D } from "radix-ui";
import {
  BadgeCheck, CreditCard, ExternalLink, FileHeart, FileText, LayoutDashboard, LayoutGrid, LineChart, LogOut, Menu, MessageSquareText,
  Package, PanelsTopLeft, ScrollText, Settings, ShieldCheck, ShoppingBag, SlidersHorizontal, Star, TicketPercent, Truck, Users, X,
} from "lucide-react";
import { authClient } from "@/lib/auth/auth-client";
import { cn, initials } from "@/lib/utils";
import { SheetContent, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/overlay";
import type { AdminNavItem } from "./nav";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard, LineChart, Package, LayoutGrid, BadgeCheck, SlidersHorizontal, ShoppingBag, CreditCard, Truck, TicketPercent,
  Users, FileHeart, MessageSquareText, Star, PanelsTopLeft, FileText, ShieldCheck, Settings, ScrollText,
};

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({ items, onNavigate }: { items: AdminNavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const groups = Array.from(new Set(items.map((i) => i.group)));
  return (
    <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
      {groups.map((group) => (
        <div key={group}>
          <p className="px-3 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/35">{group}</p>
          <ul className="space-y-0.5">
            {items
              .filter((i) => i.group === group)
              .map((item) => {
                const Icon = ICONS[item.icon] ?? LayoutDashboard;
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-[13.5px] font-medium transition",
                        active ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.05] hover:text-white",
                      )}
                    >
                      {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-gold" aria-hidden />}
                      <Icon className={cn("size-[17px] shrink-0", active ? "text-gold" : "text-white/45 group-hover:text-white/80")} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-2.5 px-6 py-5">
      <span className="flex size-8 items-center justify-center rounded-full border border-gold/60 text-[11px] font-bold text-gold">CV</span>
      <span className="leading-tight">
        <span className="block text-[13px] font-bold tracking-[0.14em] text-white">CLEARVIEW</span>
        <span className="block text-[10px] font-medium tracking-[0.2em] text-gold">ADMIN</span>
      </span>
    </Link>
  );
}

export function AdminShell({ user, nav, children }: { user: { name: string; email: string; roleLabel: string }; nav: AdminNavItem[]; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-cream">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-ink lg:flex">
        <Brand />
        <SidebarNav items={nav} />
        <div className="border-t border-white/10 p-4 text-[11px] text-white/35">Signed in as {user.roleLabel}</div>
      </aside>

      <D.Root open={open} onOpenChange={setOpen}>
        <SheetContent side="left" title="Admin navigation" className="bg-ink">
          <div className="flex items-center justify-between pr-3">
            <Brand />
            <D.Close className="rounded-full p-2 text-white/70 hover:bg-white/10" aria-label="Close menu">
              <X className="size-5" />
            </D.Close>
          </div>
          <SidebarNav items={nav} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </D.Root>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="rounded-[var(--radius-md)] p-2 text-ink hover:bg-cream lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <div className="flex-1" />
          <Link href="/" target="_blank" className="hidden items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink sm:inline-flex">
            View store <ExternalLink className="size-3.5" />
          </Link>
          <ThemeToggle className="text-muted hover:bg-cream hover:text-ink" />
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 transition hover:bg-cream" aria-label="Account menu">
              <span className="flex size-8 items-center justify-center rounded-full bg-ink text-[11px] font-bold text-gold">{initials(user.name)}</span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-[13px] font-semibold text-ink">{user.name}</span>
                <span className="block text-[11px] text-muted">{user.roleLabel}</span>
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={signOut}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
