import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, FileText, Lock, Pencil, Plus } from "lucide-react";
import { AccountHeader } from "@/components/account/ui";
import { DeletePrescriptionButton } from "@/components/account/prescription-client";
import { PrescriptionStatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/session";
import { listPrescriptionsForUser } from "@/lib/services/prescriptions";
import { getSettings } from "@/lib/services/settings";
import { formatDate, formatDiopter } from "@/lib/utils";

export const metadata: Metadata = { title: "Prescriptions" };

type Eye = { sph: number | null; cyl: number | null; axis: number | null; add: number | null };

function hasValues(e: Eye) {
  return e.sph !== null || e.cyl !== null || e.axis !== null || e.add !== null;
}

function EyeRow({ label, eye }: { label: string; eye: Eye }) {
  return (
    <tr>
      <th scope="row" className="py-1.5 pr-3 text-left text-[12px] font-semibold text-muted">
        {label}
      </th>
      <td className="px-2 py-1.5 tabular-nums">{formatDiopter(eye.sph)}</td>
      <td className="px-2 py-1.5 tabular-nums">{formatDiopter(eye.cyl)}</td>
      <td className="px-2 py-1.5 tabular-nums">{eye.axis !== null ? `${eye.axis}°` : "—"}</td>
      <td className="px-2 py-1.5 tabular-nums">{formatDiopter(eye.add)}</td>
    </tr>
  );
}

export default async function AccountPrescriptionsPage() {
  const user = await requireUser("/account/prescriptions");
  const [prescriptions, settings] = await Promise.all([listPrescriptionsForUser(user.id), getSettings()]);
  const retentionYears = settings.prescriptionRetentionDays >= 365 ? Math.round((settings.prescriptionRetentionDays / 365) * 10) / 10 : null;

  return (
    <div className="space-y-6">
      <AccountHeader
        title="My prescriptions"
        description="Every prescription is checked by a qualified optician before your lenses are made."
        actions={
          <Button asChild>
            <Link href="/account/prescriptions/new">
              <Plus aria-hidden /> Add prescription
            </Link>
          </Button>
        }
      />

      {prescriptions.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title="No prescriptions saved"
          description="Enter your values or upload a photo of your prescription. You can reuse it for future orders."
          action={
            <Button asChild>
              <Link href="/account/prescriptions/new">Add prescription</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-4">
          {prescriptions.map((rx) => {
            const right = { sph: rx.rightSph, cyl: rx.rightCyl, axis: rx.rightAxis, add: rx.rightAdd };
            const left = { sph: rx.leftSph, cyl: rx.leftCyl, axis: rx.leftAxis, add: rx.leftAdd };
            const showPowers = hasValues(right) || hasValues(left);
            const fileAvailable = Boolean(rx.fileName) && !rx.fileDeletedAt;
            const editable = rx.status === "PENDING" || rx.status === "REQUIRES_CORRECTION";
            const deletable = rx._count.orderItems === 0;
            const pd = rx.pd !== null ? `${rx.pd} mm` : rx.pdRight !== null || rx.pdLeft !== null ? `R ${rx.pdRight ?? "—"} / L ${rx.pdLeft ?? "—"} mm` : null;
            return (
              <li key={rx.id} className="rounded-[var(--radius-lg)] border border-line bg-white">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                  <div>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[15px] font-bold text-ink">{rx.reference}</span>
                      <PrescriptionStatusBadge status={rx.status} />
                      <Badge>{rx.source === "UPLOAD" ? "Uploaded file" : "Entered manually"}</Badge>
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      For {rx.customerName} · Submitted {formatDate(rx.createdAt)}
                      {rx.prescriptionDate && ` · Prescribed ${formatDate(rx.prescriptionDate)}`}
                      {rx._count.orderItems > 0 && ` · Used on ${rx._count.orderItems} order item${rx._count.orderItems === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {fileAvailable && (
                      <Button asChild variant="outline" size="sm">
                        <a href={`/api/prescriptions/${rx.id}/file`} target="_blank" rel="noopener noreferrer">
                          View file <ExternalLink aria-hidden />
                        </a>
                      </Button>
                    )}
                    {editable && (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/account/prescriptions/${rx.id}/edit`}>
                          <Pencil aria-hidden /> Edit
                        </Link>
                      </Button>
                    )}
                    {deletable && <DeletePrescriptionButton id={rx.id} reference={rx.reference} />}
                  </div>
                </div>

                <div className="space-y-3 px-5 py-4">
                  {(rx.status === "REQUIRES_CORRECTION" || rx.status === "REJECTED") && rx.customerMessage && (
                    <p className={rx.status === "REJECTED" ? "rounded-[var(--radius-md)] bg-danger-soft px-3 py-2 text-[13px] text-ink-3" : "rounded-[var(--radius-md)] bg-warning-soft px-3 py-2 text-[13px] text-ink-3"}>
                      <span className="font-semibold text-ink">Optician&apos;s note:</span> {rx.customerMessage}
                    </p>
                  )}
                  {showPowers ? (
                    <div className="overflow-x-auto">
                      <table className="text-[13px] text-ink">
                        <thead>
                          <tr className="text-[11px] uppercase tracking-wide text-muted">
                            <th className="pr-3 text-left font-semibold">
                              <span className="sr-only">Eye</span>
                            </th>
                            <th className="px-2 text-left font-semibold">SPH</th>
                            <th className="px-2 text-left font-semibold">CYL</th>
                            <th className="px-2 text-left font-semibold">Axis</th>
                            <th className="px-2 text-left font-semibold">ADD</th>
                          </tr>
                        </thead>
                        <tbody>
                          <EyeRow label="Right (OD)" eye={right} />
                          <EyeRow label="Left (OS)" eye={left} />
                        </tbody>
                      </table>
                      {pd && <p className="mt-1.5 text-[12.5px] text-muted">PD: {pd}</p>}
                    </div>
                  ) : (
                    <p className="text-[13px] text-muted">
                      {rx.fileDeletedAt
                        ? "The details of this prescription were deleted under our retention policy."
                        : rx.source === "UPLOAD"
                          ? "Our optician reads the values from your uploaded file."
                          : "No values entered."}
                    </p>
                  )}
                  {!deletable && <p className="text-[12px] text-muted">Linked to an order, so it is kept for that order&apos;s records.</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-line bg-white p-4 text-[13px] text-ink-3">
        <Lock className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
        <p>
          Your prescriptions are stored privately and are only visible to you and our authorised optical staff. Files open through short-lived secure links.
          {` We keep prescription details and files for ${retentionYears ? `${retentionYears} year${retentionYears === 1 ? "" : "s"}` : `${settings.prescriptionRetentionDays} days`} after submission (longer only while a related order is in progress), then delete them automatically.`}{" "}
          Prescriptions not linked to an order can be deleted at any time.
        </p>
      </div>
    </div>
  );
}
