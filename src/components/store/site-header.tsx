import { Suspense } from "react";
import Link from "next/link";
import { MessageCircle, ShoppingBag, UserRound } from "lucide-react";
import { getSettings } from "@/lib/services/settings";
import { getContent, getPublishedPageSlugs } from "@/lib/services/content";
import { getCurrentUser } from "@/lib/auth/session";
import { getCartCount } from "@/lib/services/cart";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { Logo } from "./logo";
import { DesktopNav, MobileMenu, SearchButton } from "./header-client";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export async function AnnouncementBar() {
  const content = await getContent("announcement");
  if (content.items.length === 0 && !content.showTrackOrder && !content.showHelp) return null;
  return (
    <div className="surface-dark border-b border-white/[0.06] bg-[#0a0a0a] text-[11.5px] text-white/70">
      <div className="container-page flex h-9 items-center justify-between gap-6">
        <ul className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {content.items.map((item, i) => (
            <li key={item} className="flex items-center gap-5">
              {i > 0 && <span className="size-1 rounded-full bg-gold/70" aria-hidden />}
              <span className={i === 0 ? "font-semibold text-gold" : undefined}>{item}</span>
            </li>
          ))}
        </ul>
        <div className="hidden shrink-0 items-center gap-5 sm:flex">
          {content.showTrackOrder && (
            <Link href="/track-order" className="transition hover:text-gold">
              Track order
            </Link>
          )}
          {content.showHelp && (
            <Link href="/help" className="transition hover:text-gold">
              Help
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

async function HeaderAccount() {
  const user = await getCurrentUser();
  return (
    <Link
      href={user ? "/account" : "/login"}
      className="flex items-center gap-2 rounded-full p-2.5 text-white/80 transition hover:bg-white/10 hover:text-white"
      aria-label={user ? "My account" : "Sign in"}
    >
      <UserRound className="size-[19px]" />
      {user && <span className="hidden max-w-24 truncate text-[12.5px] font-medium xl:inline">{user.name.split(" ")[0]}</span>}
    </Link>
  );
}

async function HeaderCart() {
  const count = await getCartCount();
  return <CartLink count={count} />;
}

function CartLink({ count }: { count: number }) {
  return (
    <Link
      href="/cart"
      className="relative rounded-full p-2.5 text-white/80 transition hover:bg-white/10 hover:text-white"
      aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`}
      data-testid="header-cart"
    >
      <ShoppingBag className="size-[19px]" />
      {count > 0 && (
        <span className="absolute right-0.5 top-0.5 flex min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[10.5px] font-bold leading-[18px] text-ink" data-testid="cart-count">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

export async function SiteHeader() {
  const [settings, pages] = await Promise.all([getSettings(), getPublishedPageSlugs()]);
  const showAbout = pages.some((p) => p.slug === "about");
  const wa = whatsappLink(settings.whatsappNumber, whatsappMessages.support(settings.businessName));
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-ink/95 backdrop-blur supports-[backdrop-filter]:bg-ink/85">
      <div className="container-page flex h-[68px] items-center gap-1.5 min-[400px]:gap-3 lg:h-[76px]">
        <MobileMenu businessName={settings.businessName} phone={settings.phone} whatsappUrl={wa} showAbout={showAbout} />
        <Logo name={settings.businessName} className="mr-auto lg:mr-6" />
        <div className="hidden flex-1 justify-center lg:flex">
          <DesktopNav showAbout={showAbout} />
        </div>
        <div className="flex items-center gap-0.5">
          {(wa || settings.phone) && (
            <a
              href={wa ?? `tel:${settings.phone.replace(/\s/g, "")}`}
              target={wa ? "_blank" : undefined}
              rel="noopener noreferrer"
              className="mr-2 hidden items-center gap-2 whitespace-nowrap rounded-full border border-gold/50 px-3.5 py-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-gold transition hover:bg-gold hover:text-ink xl:inline-flex"
            >
              <MessageCircle className="size-4" /> WhatsApp / Call
            </a>
          )}
          <ThemeToggle className="hidden sm:flex" />
          <SearchButton />
          <span className="hidden min-[375px]:contents">
            {/* Below 375px the account link lives in the menu, so the cart always fits. */}
            <Suspense
              fallback={
                <span className="inline-flex p-2.5 text-white/60">
                  <UserRound className="size-[19px]" />
                </span>
              }
            >
              <HeaderAccount />
            </Suspense>
          </span>
          <Suspense fallback={<CartLink count={0} />}>
            <HeaderCart />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
