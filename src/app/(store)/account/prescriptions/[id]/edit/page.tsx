import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountHeader } from "@/components/account/ui";
import { EditPrescription } from "@/components/account/prescription-client";
import { safeNext } from "@/components/account/safe-next";
import { PrescriptionStatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Edit prescription" };

export default async function EditPrescriptionPage({ params, searchParams }: PageProps<"/account/prescriptions/[id]/edit">) {
  const { id } = await params;
  const user = await requireUser(`/account/prescriptions/${encodeURIComponent(id)}/edit`);
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next, "/account/prescriptions") : null;

  const rx = await db.prescription.findFirst({
    where: { id: id.slice(0, 64), userId: user.id },
    select: {
      id: true,
      reference: true,
      status: true,
      customerMessage: true,
      customerName: true,
      phone: true,
      email: true,
      rightSph: true,
      rightCyl: true,
      rightAxis: true,
      rightAdd: true,
      leftSph: true,
      leftCyl: true,
      leftAxis: true,
      leftAdd: true,
      pd: true,
      pdRight: true,
      pdLeft: true,
      prescriptionDate: true,
      notes: true,
      fileName: true,
      fileDeletedAt: true,
    },
  });
  if (!rx) notFound();

  const editable = rx.status === "PENDING" || rx.status === "REQUIRES_CORRECTION";
  const { reference, status, customerMessage, fileDeletedAt, ...existing } = rx;

  return (
    <div className="space-y-6">
      <AccountHeader
        back={next?.startsWith("/account/orders/") ? { href: next, label: "Back to order" } : { href: "/account/prescriptions", label: "My prescriptions" }}
        title={`Edit prescription ${reference}`}
        actions={<PrescriptionStatusBadge status={status} />}
      />

      {!editable ? (
        <div className="space-y-4">
          <FormAlert tone="info">This prescription is already being reviewed or has been finalised, so it can no longer be edited. If something is wrong, add a new prescription or contact us.</FormAlert>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/account/prescriptions/new">Add a new prescription</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/account/prescriptions">Back to prescriptions</Link>
            </Button>
          </div>
        </div>
      ) : (
        <>
          {status === "REQUIRES_CORRECTION" && customerMessage && (
            <FormAlert tone="warning">
              <span className="font-semibold">Optician&apos;s note:</span> {customerMessage}
            </FormAlert>
          )}
          <p className="text-[13px] text-muted">Saving sends the prescription back to our optician for verification.</p>
          <div className="rounded-[var(--radius-lg)] border border-line bg-white p-5 sm:p-6">
            <EditPrescription existing={{ ...existing, fileName: fileDeletedAt ? null : existing.fileName }} next={next} />
          </div>
        </>
      )}
    </div>
  );
}
