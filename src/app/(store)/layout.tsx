import { Suspense } from "react";
import { getSettings } from "@/lib/services/settings";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { absoluteUrl } from "@/lib/utils";
import { AnnouncementBar, SiteHeader } from "@/components/store/site-header";
import { SiteFooter } from "@/components/store/site-footer";
import { WhatsAppFab } from "@/components/store/whatsapp-fab";
import { JsonLd } from "@/components/store/json-ld";

async function SupportFab() {
  const settings = await getSettings();
  const wa = (msg: string) => whatsappLink(settings.whatsappNumber, msg);
  const items = [
    wa(whatsappMessages.support(settings.businessName)) && {
      label: "Chat with a lens expert",
      description: "Get help choosing the right lens",
      href: wa(whatsappMessages.support(settings.businessName))!,
      icon: "chat" as const,
      external: true,
    },
    // The prescription itself is never sent through WhatsApp links – customers upload it securely.
    { label: "Share prescription securely", description: "Upload a photo or PDF to your account", href: "/upload-prescription", icon: "rx" as const },
    { label: "Track an order", description: "Check your order status", href: "/track-order", icon: "search" as const },
    settings.phone && { label: `Call ${settings.phone}`, description: "Talk to us directly", href: `tel:${settings.phone.replace(/\s/g, "")}`, icon: "call" as const },
  ].filter((i): i is Exclude<typeof i, false | "" | null> => !!i);
  return <WhatsAppFab items={items} />;
}

async function OrganizationJsonLd() {
  const s = await getSettings();
  const sameAs = Object.values(s.socialLinks).filter(Boolean);
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "Optician",
        name: s.businessName,
        slogan: s.tagline,
        url: absoluteUrl("/"),
        logo: absoluteUrl("/icon.svg"),
        image: absoluteUrl("/images/og-default.svg"),
        ...(s.phone ? { telephone: s.phone } : {}),
        ...(s.email ? { email: s.email } : {}),
        ...(s.address ? { address: { "@type": "PostalAddress", streetAddress: s.address, addressLocality: "Lucknow", addressRegion: "Uttar Pradesh", addressCountry: "IN" } } : {}),
        areaServed: s.serviceLocations.map((name) => ({ "@type": "City", name })),
        currenciesAccepted: s.currency,
        ...(sameAs.length ? { sameAs } : {}),
      }}
    />
  );
}

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-gold focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink">
        Skip to content
      </a>
      <Suspense fallback={null}>
        <AnnouncementBar />
      </Suspense>
      <Suspense fallback={<div className="sticky top-0 z-40 h-[68px] bg-ink lg:h-[76px]" />}>
        <SiteHeader />
      </Suspense>
      <main id="main" className="flex-1">
        {children}
      </main>
      <Suspense fallback={<div className="h-96 bg-ink" />}>
        <SiteFooter />
      </Suspense>
      <Suspense fallback={null}>
        <SupportFab />
        <OrganizationJsonLd />
      </Suspense>
    </div>
  );
}
