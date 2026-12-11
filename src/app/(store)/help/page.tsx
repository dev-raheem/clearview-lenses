import Link from "next/link";
import type { Metadata } from "next";
import { ChevronDown, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { getSettings } from "@/lib/services/settings";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { formatINR } from "@/lib/money";
import { PageHero } from "@/components/store/catalog-view";
import { EnquiryForm } from "@/components/store/enquiry-form";
import { JsonLd } from "@/components/store/json-ld";

export const metadata: Metadata = {
  title: "Help & FAQs",
  description: "Answers about prescriptions, lens types, delivery, payment and returns – and how to contact our lens experts.",
  alternates: { canonical: "/help" },
};

export default async function HelpPage() {
  const s = await getSettings();
  const wa = whatsappLink(s.whatsappNumber, whatsappMessages.support(s.businessName));
  const locations = s.serviceLocations.join(", ");

  const faqs: { q: string; a: string }[] = [
    {
      q: "Which lens type do I need?",
      a: "If your prescription has only SPH/CYL/AXIS values, single vision lenses are usually right. An ADD value usually means you need progressive lenses (all distances) or office lenses (screen and desk work). Our lens finder can guide you, and our optician confirms suitability when verifying your prescription.",
    },
    {
      q: "How do I share my prescription?",
      a: "Upload a clear photo or PDF, or type your power in, from the product page, your cart, the Upload prescription page or your order page. Please don't send prescriptions over WhatsApp or email – our upload is private and secure.",
    },
    {
      q: "Who checks my prescription?",
      a: "Every prescription is checked by a qualified optician before production. We never interpret prescriptions automatically. If anything is unclear we will contact you, and nothing is made until it is verified.",
    },
    {
      q: "Can I order first and add my prescription later?",
      a: "Yes. Choose “Add prescription later” and upload it from your order page. Production starts once it has been verified.",
    },
    {
      q: "Where do you deliver?",
      a: `We currently deliver in ${locations}.${s.shippingFee > 0 ? ` Delivery costs ${formatINR(s.shippingFee)}${s.freeShippingThreshold !== null ? ` and is free on orders over ${formatINR(s.freeShippingThreshold)}` : ""}.` : " Delivery is free."}`,
    },
    {
      q: "How can I pay?",
      a: [
        s.onlinePaymentEnabled ? "You can pay online with UPI, cards, netbanking or wallets through Razorpay." : null,
        s.codEnabled ? `Cash on Delivery is available${s.codMaxOrderValue !== null ? ` for orders up to ${formatINR(s.codMaxOrderValue)}` : ""}.` : null,
      ]
        .filter(Boolean)
        .join(" ") || "Please contact us to arrange payment.",
    },
    ...(s.returnPolicy ? [{ q: "What if there's a problem with my lenses?", a: s.returnPolicy }] : []),
    ...(s.warrantyInfo ? [{ q: "Is there a warranty?", a: s.warrantyInfo }] : []),
    {
      q: "Can I cancel my order?",
      a: "You can cancel free of charge before lens production starts, from your order page or by contacting us. Online payments are refunded to the original payment method.",
    },
    {
      q: "What do index numbers like 1.60 or 1.67 mean?",
      a: "The index describes how thin a lens is. Higher index lenses are thinner and lighter, which matters more for stronger powers. As a rough guide: 1.50 for low powers, 1.60 for medium, 1.67 or 1.74 for high powers.",
    },
  ];

  const contacts = [
    wa && { icon: MessageCircle, title: "WhatsApp", text: "Chat with a lens expert", href: wa, external: true },
    s.phone && { icon: Phone, title: "Call us", text: s.phone, href: `tel:${s.phone.replace(/\s/g, "")}` },
    s.email && { icon: Mail, title: "Email", text: s.email, href: `mailto:${s.email}` },
  ].filter((c): c is { icon: typeof Phone; title: string; text: string; href: string; external?: boolean } => !!c);

  return (
    <>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }} />
      <PageHero image="/images/photos/office-desk.jpg" eyebrow="Help centre" title="How can we help?" description="Answers to common questions, and real people when you need them." />
      <div className="container-page grid gap-12 py-12 sm:py-16 lg:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="faq">
          <h2 id="faq" className="text-2xl font-bold">
            Frequently asked questions
          </h2>
          <div className="mt-6 divide-y divide-line rounded-[var(--radius-xl)] border border-line">
            {faqs.map((f) => (
              <details key={f.q} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-display font-semibold text-ink">
                  {f.q}
                  <ChevronDown className="size-4 shrink-0 text-muted transition group-open:rotate-180" />
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-ink-3">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted">
            Looking for an order?{" "}
            <Link href="/track-order" className="font-semibold text-ink underline underline-offset-2">
              Track it here
            </Link>
            .
          </p>
        </section>

        <aside className="space-y-6">
          {contacts.length > 0 && (
            <div className="space-y-3">
              {contacts.map((c) => (
                <a
                  key={c.title}
                  href={c.href}
                  target={c.external ? "_blank" : undefined}
                  rel={c.external ? "noopener noreferrer" : undefined}
                  className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-line p-4 transition hover:border-ink"
                >
                  <span className="flex size-11 items-center justify-center rounded-full bg-ink text-gold">
                    <c.icon className="size-5" />
                  </span>
                  <span>
                    <span className="block font-semibold text-ink">{c.title}</span>
                    <span className="block text-sm text-muted">{c.text}</span>
                  </span>
                </a>
              ))}
              {s.address && (
                <p className="flex items-start gap-3 rounded-[var(--radius-lg)] bg-cream p-4 text-sm text-ink-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-gold-deep" /> <span className="whitespace-pre-line">{s.address}</span>
                </p>
              )}
            </div>
          )}
          <div className="rounded-[var(--radius-xl)] border border-line bg-white p-6">
            <h2 className="text-xl font-bold">Send us a message</h2>
            <p className="mb-5 mt-1 text-sm text-muted">We&apos;ll get back to you by phone or email.</p>
            <EnquiryForm type="CONTACT" messageLabel="How can we help?" />
          </div>
        </aside>
      </div>
    </>
  );
}
