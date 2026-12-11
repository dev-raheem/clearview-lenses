import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CircleCheck, FileText, Glasses, PackageCheck, ShieldCheck, Stethoscope, Truck, Upload } from "lucide-react";
import { getContent } from "@/lib/services/content";
import { getSettings } from "@/lib/services/settings";
import { PageHero } from "@/components/store/catalog-view";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "How It Works",
  description: "Choose your lens, share your prescription securely, let our optician verify it, and get your lenses fitted and delivered.",
  alternates: { canonical: "/how-it-works" },
};

const ICONS = [Glasses, Upload, Stethoscope, Truck, PackageCheck];

export default async function HowItWorksPage() {
  const [content, settings] = await Promise.all([getContent("howItWorks"), getSettings()]);
  const details = [
    {
      title: "Choose your lens",
      points: ["Pick a lens type – single vision, progressive or office/digital.", "Choose a thickness (index) and coating. The price updates as you choose.", "Not sure? Use the lens finder or ask us on WhatsApp."],
    },
    {
      title: "Share your prescription",
      points: [
        "Upload a clear photo or PDF of a recent prescription, or type in your power.",
        "Files are stored privately – only you and our verification team can open them.",
        "You can also order first and add your prescription later.",
      ],
    },
    {
      title: "We verify your power",
      points: [
        "A qualified optician checks every prescription by hand before production.",
        "If something is unclear or missing, we contact you – nothing is made until it is verified.",
        "Some high or complex powers need a price confirmation before ordering.",
      ],
    },
    {
      title: "Fitting & delivery",
      points: [
        "Your lenses are made, quality-checked and fitted.",
        `We deliver across ${settings.serviceLocations.join(", ")} and keep you updated at every step.`,
        "Track your order anytime from your account or the order tracking page.",
      ],
    },
  ];

  return (
    <>
      <PageHero image="/images/photos/eye-chart.jpg" eyebrow="How it works" title={content.title} description={content.subtitle} />
      <div className="container-page py-12 sm:py-16">
        <ol className="space-y-6">
          {details.map((d, i) => {
            const Icon = ICONS[i] ?? CircleCheck;
            const step = content.steps[i];
            return (
              <li key={d.title} className="grid gap-6 rounded-[var(--radius-xl)] border border-line bg-white p-6 sm:grid-cols-[88px_1fr] sm:p-8">
                <div className="relative flex size-16 items-center justify-center rounded-full border border-gold/50 bg-cream text-gold-deep">
                  <Icon className="size-7" />
                  <span className="absolute -right-1 -top-1 flex size-7 items-center justify-center rounded-full bg-ink text-xs font-bold text-gold">{i + 1}</span>
                </div>
                <div>
                  <h2 className="text-xl font-bold">{step?.title ?? d.title}</h2>
                  {step?.description && <p className="mt-1 text-muted">{step.description}</p>}
                  <ul className="mt-4 space-y-2">
                    {d.points.map((p) => (
                      <li key={p} className="flex items-start gap-2.5 text-sm text-ink-3">
                        <CircleCheck className="mt-0.5 size-4 shrink-0 text-gold-deep" /> {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-12 grid gap-5 md:grid-cols-2">
          <div className="rounded-[var(--radius-xl)] bg-ink p-8 text-white">
            <ShieldCheck className="size-8 text-gold" />
            <h2 className="mt-4 text-2xl font-bold text-white">Your prescription is safe with us</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/65">
              Prescriptions are medical information. We store them in private storage, share them only through short-lived secure links, and never send them over public links or messaging. We never interpret prescriptions automatically – a person always checks them.
            </p>
            <Link href="/legal/privacy-policy" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-gold hover:underline">
              Read our privacy policy <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="rounded-[var(--radius-xl)] border border-line bg-cream p-8">
            <FileText className="size-8 text-gold-deep" />
            <h2 className="mt-4 text-2xl font-bold">Ready to start?</h2>
            <p className="mt-3 text-sm text-muted">Pick your lenses now, or upload your prescription first and choose later.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/lenses">
                  Shop lenses <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/upload-prescription">
                  <Upload /> Upload prescription
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
