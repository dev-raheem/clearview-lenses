"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bookmark, FileText, LayoutDashboard, LogOut, MapPin, Package, Settings } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/auth-client";
import { cn, initials } from "@/lib/utils";

const NAV = [
  { href: "/account", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/account/orders", label: "Orders", icon: Package },
  { href: "/account/prescriptions", label: "Prescriptions", icon: FileText },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
  { href: "/account/saved", label: "Saved lenses", icon: Bookmark },
  { href: "/account/settings", label: "Settings", icon: Settings },
] as const;

export function AccountNav({ user }: { user: { name: string; email: string } }) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  async function signOut() {
    setSigningOut(true);
    const { error } = await authClient.signOut();
    if (error) {
      setSigningOut(false);
      toast.error("We couldn't sign you out. Please try again.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  const itemBase =
    "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors lg:rounded-[var(--radius-md)] lg:px-3.5 lg:py-2.5 [&_svg]:size-[18px] [&_svg]:shrink-0";

  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <div className="mb-5 hidden items-center gap-3 rounded-[var(--radius-lg)] border border-line bg-white p-4 lg:flex">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink font-display text-sm font-bold text-gold">{initials(user.name)}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
          <p className="truncate text-[12.5px] text-muted">{user.email}</p>
        </div>
      </div>
      <nav aria-label="Account" className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden">
        <ul className="flex gap-2 lg:flex-col lg:gap-1">
          {NAV.map((item) => {
            const active = "exact" in item && item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    itemBase,
                    active ? "bg-ink text-white [&_svg]:text-gold" : "border border-line bg-white text-ink-3 hover:border-line-strong hover:text-ink lg:border-transparent lg:bg-transparent lg:hover:bg-white",
                  )}
                >
                  <Icon aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li className="lg:mt-3 lg:border-t lg:border-line lg:pt-3">
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className={cn(itemBase, "w-full border border-line bg-white text-ink-3 hover:text-danger disabled:opacity-60 lg:border-transparent lg:bg-transparent lg:hover:bg-white")}
            >
              <LogOut aria-hidden />
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </li>
        </ul>
      </nav>
    </aside>
  );
}
