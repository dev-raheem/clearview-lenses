import { Suspense } from "react";
import type { Metadata } from "next";
import { CatalogResults, CatalogSkeleton, PageHero } from "@/components/store/catalog-view";

export const metadata: Metadata = {
  title: "Prescription Power Lenses",
  description: "Shop single vision, progressive and office lenses from ZEISS, Essilor and ClearView. Choose your lens index and coating, then upload your prescription.",
  alternates: { canonical: "/lenses" },
};

export default function LensesPage(props: PageProps<"/lenses">) {
  return (
    <>
      <PageHero
        eyebrow="Power lenses"
        title="Prescription lenses for every need"
        description="Prices are per pair of lenses. Choose your thickness (index) and coating on the next step – your prescription is verified by an optician before production."
      />
      <div className="container-page py-10 sm:py-14">
        <Suspense fallback={<CatalogSkeleton />}>
          <CatalogResults searchParams={props.searchParams} basePath="/lenses" />
        </Suspense>
      </div>
    </>
  );
}
