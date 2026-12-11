"use client";

import * as React from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { PrescriptionForm, type PrescriptionDefaults } from "@/components/shared/prescription-form";
import { Button } from "@/components/ui/button";

export function UploadPrescriptionClient({ defaults }: { defaults: PrescriptionDefaults }) {
  const [saved, setSaved] = React.useState<{ id: string; reference?: string } | null>(null);
  if (saved) {
    return (
      <div className="rounded-[var(--radius-xl)] border border-success/25 bg-success-soft p-8 text-center" role="status">
        <CircleCheck className="mx-auto size-12 text-success" />
        <h2 className="mt-4 text-2xl font-bold">Prescription received</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-3">
          {saved.reference ? `Reference ${saved.reference}. ` : ""}Our optician will verify it and we&apos;ll email you once it&apos;s checked. You can now choose your lenses and attach it.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/lenses">Choose lenses</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/account/prescriptions">My prescriptions</Link>
          </Button>
          <Button type="button" variant="ghost" onClick={() => setSaved(null)}>
            Upload another
          </Button>
        </div>
      </div>
    );
  }
  return <PrescriptionForm defaults={defaults} initialMode="upload" submitLabel="Submit prescription" onSaved={setSaved} />;
}
