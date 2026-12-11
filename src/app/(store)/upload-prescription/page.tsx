import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Clock, EyeOff, FileCheck2, Lock, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { PageHero } from "@/components/store/catalog-view";
import { UploadPrescriptionClient } from "@/components/store/upload-prescription-client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = {
  title: "Upload Your Prescription",
  description: "Securely upload a photo or PDF of your eye prescription, or enter your power. Every prescription is verified by a qualified optician.",
  alternates: { canonical: "/upload-prescription" },
};

async function UploadArea() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="rounded-[var(--radius-xl)] border border-line bg-cream p-8 text-center">
        <Lock className="mx-auto size-10 text-gold-deep" />
        <h2 className="mt-4 text-2xl font-bold">Sign in to upload securely</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">Prescriptions are private medical information, so they are always linked to your account. Only you and our verification team can see them.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/login?next=/upload-prescription">Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/register?next=/upload-prescription">Create an account</Link>
          </Button>
        </div>
        <p className="mt-5 text-xs text-muted">
          Prefer to order first?{" "}
          <Link href="/lenses" className="font-semibold text-ink underline underline-offset-2">
            Choose lenses
          </Link>{" "}
          and add your prescription after ordering.
        </p>
      </div>
    );
  }
  return <UploadPrescriptionClient defaults={{ customerName: user.name, phone: user.phone ?? "", email: user.email }} />;
}

export default function UploadPrescriptionPage() {
  const points = [
    { icon: Lock, title: "Private storage", text: "Files are stored privately and opened only through short-lived secure links." },
    { icon: FileCheck2, title: "Human verification", text: "A qualified optician checks every prescription. We never interpret it automatically." },
    { icon: EyeOff, title: "Never shared publicly", text: "We don't ask for prescriptions over WhatsApp or email." },
    { icon: Clock, title: "Quick turnaround", text: "We'll let you know by email once it's verified or if anything needs clarifying." },
  ];
  return (
    <>
      <PageHero image="/images/photos/eye-chart.jpg" eyebrow="Prescription" title="Upload your prescription" description="A clear photo or PDF of a recent prescription (JPG, PNG or PDF, up to 4 MB) – or type in your power." />
      <div className="container-page grid gap-10 py-12 sm:py-16 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <Suspense fallback={<Skeleton className="h-[520px] rounded-[var(--radius-xl)]" />}>
            <UploadArea />
          </Suspense>
        </div>
        <aside className="space-y-4">
          <div className="rounded-[var(--radius-xl)] bg-ink p-7 text-white">
            <ShieldCheck className="size-8 text-gold" />
            <h2 className="mt-4 text-xl font-bold text-white">Your data is protected</h2>
            <ul className="mt-5 space-y-5">
              {points.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <p.icon className="mt-0.5 size-5 shrink-0 text-gold" />
                  <span>
                    <span className="block text-sm font-semibold text-white">{p.title}</span>
                    <span className="block text-[13px] leading-relaxed text-white/60">{p.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[var(--radius-xl)] border border-line p-6 text-sm text-ink-3">
            <p className="font-display font-bold text-ink">Tips for a clear photo</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              <li>Place the prescription on a flat, well-lit surface.</li>
              <li>Make sure all values and the date are readable.</li>
              <li>Include the doctor&apos;s or clinic&apos;s details if shown.</li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
