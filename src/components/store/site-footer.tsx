import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getSettings, TAGS } from "@/lib/services/settings";
import { getCategories } from "@/lib/services/catalog";
import { getPublishedPageSlugs } from "@/lib/services/content";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { isRazorpayConfigured } from "@/lib/env";
import { Logo } from "./logo";
import { NewsletterForm } from "./newsletter-form";
import { FacebookIcon, InstagramIcon, XIcon, YoutubeIcon } from "./social-icons";

function FooterLinks({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="eyebrow mb-4 text-gold">{title}</h3>
      <ul className="space-y-2.5">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-sm text-white/65 transition hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export async function SiteFooter() {
  "use cache";
  cacheTag(TAGS.settings, TAGS.catalog, TAGS.pages);
  cacheLife("hours");

  const [settings, categories, pages] = await Promise.all([getSettings(), getCategories(), getPublishedPageSlugs()]);
  // Policy links appear only for pages the owner has published.
  const published = new Set(pages.map((p) => p.slug));
  const policyLinks = (
    [
      ["about", "About us"],
      ["shipping-policy", "Shipping policy"],
      ["return-policy", "Returns & warranty"],
      ["privacy-policy", "Privacy policy"],
      ["terms-and-conditions", "Terms & conditions"],
    ] as const
  )
    .filter(([slug]) => published.has(slug))
    .map(([slug, label]): [string, string] => [slug === "about" ? "/about" : `/legal/${slug}`, label]);
  const wa = whatsappLink(settings.whatsappNumber, whatsappMessages.support(settings.businessName));
  const social = [
    { href: settings.socialLinks.instagram, label: "Instagram", Icon: InstagramIcon },
    { href: settings.socialLinks.facebook, label: "Facebook", Icon: FacebookIcon },
    { href: settings.socialLinks.youtube, label: "YouTube", Icon: YoutubeIcon },
    { href: settings.socialLinks.x, label: "X", Icon: XIcon },
  ].filter((s): s is typeof s & { href: string } => !!s.href);
  const paymentLabels = [
    settings.onlinePaymentEnabled && isRazorpayConfigured() ? "UPI · Cards · Netbanking (Razorpay)" : null,
    settings.codEnabled ? "Cash on Delivery" : null,
  ].filter(Boolean);

  return (
    <footer className="bg-ink text-white">
      <div className="border-b border-white/[0.07]">
        <div className="container-page grid gap-8 py-12 md:grid-cols-[1.2fr_1fr] md:items-center">
          <div>
            <p className="eyebrow text-gold">Stay in focus</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white md:text-[28px]">Lens care tips & exclusive offers</h2>
            <p className="mt-2 max-w-md text-sm text-white/60">No spam. Unsubscribe anytime.</p>
          </div>
          <NewsletterForm />
        </div>
      </div>

      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.2fr]">
        <div className="space-y-5">
          <Logo name={settings.businessName} />
          <p className="max-w-xs text-sm leading-relaxed text-white/60">
            {settings.footerAbout || `${settings.tagline} Premium prescription lenses, verified by opticians and delivered in ${settings.serviceLocations.join(", ")}.`}
          </p>
          {social.length > 0 && (
            <ul className="flex gap-2">
              {social.map(({ href, label, Icon }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="flex size-9 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:border-gold hover:text-gold">
                    <Icon className="size-4" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <FooterLinks
          title="Shop"
          links={[
            ["/lenses", "All power lenses"],
            ["/lens-finder", "Lens finder"],
            ...categories.slice(0, 4).map((c) => [`/categories/${c.slug}`, c.name] as [string, string]),
          ]}
        />
        <FooterLinks
          title="Help"
          links={[
            ["/how-it-works", "How it works"],
            ["/upload-prescription", "Upload prescription"],
            ["/track-order", "Track your order"],
            ["/help", "FAQs & contact"],
            ["/account", "My account"],
          ]}
        />
        {policyLinks.length > 0 ? <FooterLinks title="Policies" links={policyLinks} /> : <div />}

        <div>
          <h3 className="eyebrow mb-4 text-gold">Contact</h3>
          <ul className="space-y-3 text-sm text-white/65">
            {settings.phone && (
              <li>
                <a href={`tel:${settings.phone.replace(/\s/g, "")}`} className="flex items-start gap-2.5 hover:text-white">
                  <Phone className="mt-0.5 size-4 shrink-0 text-gold" /> {settings.phone}
                </a>
              </li>
            )}
            {wa && (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2.5 hover:text-white">
                  <MessageCircle className="mt-0.5 size-4 shrink-0 text-gold" /> WhatsApp us
                </a>
              </li>
            )}
            {settings.email && (
              <li>
                <a href={`mailto:${settings.email}`} className="flex items-start gap-2.5 break-all hover:text-white">
                  <Mail className="mt-0.5 size-4 shrink-0 text-gold" /> {settings.email}
                </a>
              </li>
            )}
            {settings.address && (
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold" /> <span className="whitespace-pre-line">{settings.address}</span>
              </li>
            )}
            {!settings.phone && !wa && !settings.email && (
              <li>
                <Link href="/help" className="hover:text-white">
                  Contact form →
                </Link>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/[0.07]">
        <div className="container-page flex flex-col gap-3 py-6 text-xs text-white/45 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {settings.businessName}. All rights reserved.
            {settings.gstin ? ` · GSTIN ${settings.gstin}` : ""}
          </p>
          {paymentLabels.length > 0 && <p>Payments: {paymentLabels.join(" · ")}</p>}
        </div>
      </div>
    </footer>
  );
}
