import { Suspense } from "react";
import type { Metadata } from "next";
import { getContent } from "@/lib/services/content";
import { getBrands } from "@/lib/services/catalog";
import { getCurrentUser } from "@/lib/auth/session";
import { listPrescriptionsForUser } from "@/lib/services/prescriptions";
import { formatDiopter } from "@/lib/utils";
import { PageHero } from "@/components/store/catalog-view";
import { LensFinder } from "@/components/store/lens-finder";
import { Skeleton } from "@/components/ui/misc";

export const metadata: Metadata = {
  title: "Lens Finder – Find Your Perfect Prescription Lens",
  description: "Answer five quick questions about your needs, power and budget and get a personalised lens recommendation with live pricing.",
  alternates: { canonical: "/lens-finder" },
};

const TYPES = ["SINGLE_VISION", "PROGRESSIVE", "OFFICE_DIGITAL", "NOT_SURE"] as const;

async function FinderLoader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, brands, user] = await Promise.all([searchParams, getBrands(), getCurrentUser()]);
  const initialType = TYPES.find((t) => t === sp.type) ?? null;
  const saved = user
    ? (await listPrescriptionsForUser(user.id))
        .filter((p) => p.status !== "REJECTED")
        .slice(0, 4)
        .map((p) => ({
          id: p.id,
          reference: p.reference,
          createdAt: p.createdAt.toISOString(),
          label: p.rightSph === null && p.leftSph === null ? `Uploaded prescription – ${p.customerName}` : `${p.customerName} · R ${formatDiopter(p.rightSph)} / L ${formatDiopter(p.leftSph)}`,
        }))
    : [];
  return (
    <LensFinder
      initialType={initialType}
      brands={brands.map((b) => ({ slug: b.slug, name: b.name }))}
      user={{ signedIn: !!user, defaults: user ? { customerName: user.name, phone: user.phone ?? "", email: user.email } : undefined }}
      savedPrescriptions={saved}
    />
  );
}

export default async function LensFinderPage(props: PageProps<"/lens-finder">) {
  const content = await getContent("lensFinder");
  return (
    <>
      <PageHero image="/images/photos/reading-lenses.jpg" eyebrow="Lens finder" title={content.title} description={content.subtitle} />
      <div className="container-page max-w-3xl py-10 sm:py-14">
        <Suspense
          fallback={
            <div className="space-y-4" aria-busy="true">
              <Skeleton className="h-2" />
              <Skeleton className="h-8 w-2/3" />
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-24" />
                ))}
              </div>
            </div>
          }
        >
          <FinderLoader searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
