import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileX2, ShieldAlert } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { can, ROLE_LABELS } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { REVIEW_TRANSITIONS } from "@/lib/services/prescriptions";
import { ORDER_STATUS_LABELS, PRESCRIPTION_STATUS_LABELS } from "@/lib/orders/status";
import { formatDate, formatDateTime, formatDiopter, maskEmail, maskPhone } from "@/lib/utils";
import { DetailList, PageHeader, PrescriptionStatusBadge } from "@/components/admin/ui";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import { FormAlert } from "@/components/ui/form";
import { RxAssignForm, RxNoteForm, RxReviewPanel } from "@/components/admin/rx-review-panel";
import { RxFileViewer } from "@/components/admin/rx-file-viewer";
import { addPrescriptionNoteAction, assignPrescriptionAction, reviewPrescriptionAction } from "../actions";

export const metadata: Metadata = { title: "Review prescription" };

function axis(v: number | null) {
  return v === null ? "—" : `${v}°`;
}

function pdText(rx: { pd: number | null; pdRight: number | null; pdLeft: number | null }) {
  if (rx.pd !== null) return `${rx.pd} mm`;
  if (rx.pdRight !== null || rx.pdLeft !== null) return `R ${rx.pdRight ?? "—"} / L ${rx.pdLeft ?? "—"} mm`;
  return "—";
}

export default async function PrescriptionReviewPage({ params }: PageProps<"/admin/prescriptions/[id]">) {
  const actor = await requireStaff("prescriptions:read");
  const { id } = await params;

  const rx = await db.prescription.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true } },
      reviews: { orderBy: { createdAt: "desc" }, include: { reviewer: { select: { name: true } } } },
      orderItems: { select: { id: true, productName: true, order: { select: { id: true, orderNumber: true, status: true, createdAt: true } } } },
    },
  });
  if (!rx) notFound();

  const canReview = can(actor.role, "prescriptions:review");
  const canFiles = can(actor.role, "prescriptions:files");
  const canOrders = can(actor.role, "orders:read");
  const canPii = can(actor.role, "customers:pii");

  const assignees = canReview
    ? await db.user.findMany({
        where: { isActive: true, role: { in: ["SUPER_ADMIN", "PRESCRIPTION_VERIFIER"] } },
        orderBy: { name: "asc" },
        select: { id: true, name: true, role: true },
      })
    : [];

  const hasFile = Boolean(rx.fileKey) && !rx.fileDeletedAt;
  const fileKind = rx.fileMimeType === "application/pdf" ? "pdf" : "image";
  const hasValues = [rx.rightSph, rx.rightCyl, rx.rightAxis, rx.rightAdd, rx.leftSph, rx.leftCyl, rx.leftAxis, rx.leftAdd, rx.pd, rx.pdRight, rx.pdLeft].some((v) => v !== null);
  const orders = [...new Map(rx.orderItems.map((i) => [i.order.id, { ...i.order, items: rx.orderItems.filter((x) => x.order.id === i.order.id).map((x) => x.productName) }])).values()];

  return (
    <>
      <PageHeader
        title={`Prescription ${rx.reference}`}
        description={`${rx.source === "UPLOAD" ? "Uploaded file" : "Entered manually"} · submitted ${formatDateTime(rx.createdAt)}`}
        back={{ href: "/admin/prescriptions", label: "All prescriptions" }}
        actions={<PrescriptionStatusBadge status={rx.status} />}
      />

      <div className="mb-6 flex items-start gap-3 rounded-[var(--radius-lg)] border border-gold/40 bg-gold-soft/60 p-4 text-sm text-ink-3">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-gold-deep" />
        <p>
          <strong className="text-ink">Verify against the original – never guess.</strong> Check every value for both eyes against the customer’s original prescription. If any value is missing,
          unreadable or inconsistent, request a correction. Do not interpret prescriptions automatically or give medical advice.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Prescription values" description={rx.source === "MANUAL" ? "Typed in by the customer – confirm with the original before verifying." : "Read from the uploaded file. Values below are only those the customer typed in, if any."} />
            <div className="p-5">
              {hasValues ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-center text-sm tabular-nums">
                    <thead>
                      <tr className="border-b border-line text-[11.5px] font-semibold uppercase tracking-wider text-muted">
                        <th scope="col" className="py-2 text-left">Eye</th>
                        <th scope="col" className="py-2">SPH</th>
                        <th scope="col" className="py-2">CYL</th>
                        <th scope="col" className="py-2">AXIS</th>
                        <th scope="col" className="py-2">ADD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono text-[15px] text-ink">
                      <tr>
                        <th scope="row" className="py-3 text-left font-sans text-sm font-semibold">Right (OD)</th>
                        <td className="py-3">{formatDiopter(rx.rightSph)}</td>
                        <td className="py-3">{formatDiopter(rx.rightCyl)}</td>
                        <td className="py-3">{axis(rx.rightAxis)}</td>
                        <td className="py-3">{formatDiopter(rx.rightAdd)}</td>
                      </tr>
                      <tr>
                        <th scope="row" className="py-3 text-left font-sans text-sm font-semibold">Left (OS)</th>
                        <td className="py-3">{formatDiopter(rx.leftSph)}</td>
                        <td className="py-3">{formatDiopter(rx.leftCyl)}</td>
                        <td className="py-3">{axis(rx.leftAxis)}</td>
                        <td className="py-3">{formatDiopter(rx.leftAdd)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted">{rx.fileDeletedAt ? "Values were removed under the retention policy." : "No values were typed in. Read the values from the original file."}</p>
              )}
              <DetailList
                className="mt-4 border-t border-line pt-2"
                items={[
                  { label: "Pupillary distance (PD)", value: <span className="font-mono">{pdText(rx)}</span> },
                  { label: "Prescription date", value: formatDate(rx.prescriptionDate) },
                  { label: "Customer notes", value: rx.notes ? <span className="block max-w-md whitespace-pre-line text-left font-normal">{rx.notes}</span> : "—" },
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Original file" description={hasFile ? "Opened through a 60-second signed link. Every access is recorded in the audit log." : undefined} />
            <div className="p-5">
              {!hasFile ? (
                <div className="flex items-center gap-3 text-sm text-muted">
                  <FileX2 className="size-5" />
                  {rx.fileDeletedAt ? `The file was deleted on ${formatDate(rx.fileDeletedAt)} under the retention policy.` : "No file was uploaded – this prescription was entered manually."}
                </div>
              ) : canFiles ? (
                <RxFileViewer prescriptionId={rx.id} kind={fileKind} fileName={rx.fileName} />
              ) : (
                <p className="text-sm text-muted">Your role cannot open prescription files.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Verification history" />
            <div className="p-5">
              {rx.reviews.length === 0 ? (
                <p className="text-sm text-muted">No reviews yet.</p>
              ) : (
                <ol className="relative space-y-5 border-l border-line pl-5">
                  {rx.reviews.map((r) => (
                    <li key={r.id} className="relative">
                      <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-gold ring-4 ring-white" />
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="font-semibold text-ink">{r.reviewer?.name ?? "Former staff member"}</span>
                        {r.fromStatus !== r.toStatus ? (
                          <span className="text-muted">
                            {r.fromStatus ? PRESCRIPTION_STATUS_LABELS[r.fromStatus] : "New"} → <span className="font-medium text-ink">{PRESCRIPTION_STATUS_LABELS[r.toStatus]}</span>
                          </span>
                        ) : (
                          <Badge tone="neutral">Note</Badge>
                        )}
                        <span className="text-[12.5px] text-muted">{formatDateTime(r.createdAt)}</span>
                      </div>
                      {r.internalNote && <p className="mt-1.5 whitespace-pre-line rounded-[var(--radius-md)] bg-cream/70 px-3 py-2 text-sm text-ink-3">{r.internalNote}</p>}
                      {r.customerMessage && (
                        <p className="mt-1.5 whitespace-pre-line rounded-[var(--radius-md)] border border-warning/20 bg-warning-soft/60 px-3 py-2 text-sm text-ink-3">
                          <span className="mb-0.5 block text-[11.5px] font-semibold uppercase tracking-wider text-warning">Sent to customer</span>
                          {r.customerMessage}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {canReview && (
                <div className="mt-6 border-t border-line pt-5">
                  <RxNoteForm action={addPrescriptionNoteAction.bind(null, rx.id)} />
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Review" description={`Current status: ${PRESCRIPTION_STATUS_LABELS[rx.status]}`} />
            <div className="p-5">
              {canReview ? <RxReviewPanel allowed={REVIEW_TRANSITIONS[rx.status]} action={reviewPrescriptionAction.bind(null, rx.id)} /> : <p className="text-sm text-muted">Your role can view but not review prescriptions.</p>}
              {rx.verifiedAt && <p className="mt-4 text-[12.5px] text-muted">Verified on {formatDateTime(rx.verifiedAt)}</p>}
              {rx.customerMessage && rx.status !== "VERIFIED" && (
                <div className="mt-4">
                  <FormAlert tone="warning">
                    <span className="block text-[11.5px] font-semibold uppercase tracking-wider">Latest message to customer</span>
                    {rx.customerMessage}
                  </FormAlert>
                </div>
              )}
            </div>
          </Card>

          {canReview && (
            <Card>
              <CardHeader title="Assignment" description={rx.assignedTo ? `Assigned to ${rx.assignedTo.id === actor.id ? "you" : rx.assignedTo.name}` : "Not assigned"} />
              <div className="p-5">
                <RxAssignForm
                  action={assignPrescriptionAction.bind(null, rx.id)}
                  assignees={assignees.map((a) => ({ id: a.id, name: a.name, roleLabel: ROLE_LABELS[a.role] }))}
                  currentId={rx.assignedToId}
                  actorId={actor.id}
                />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title="Patient" />
            <div className="px-5 py-2">
              <DetailList
                items={[
                  { label: "Name", value: rx.customerName },
                  { label: "Phone", value: canPii ? rx.phone : maskPhone(rx.phone) },
                  { label: "Email", value: <span className="break-all">{canPii ? rx.email : maskEmail(rx.email)}</span> },
                  { label: "Consent given", value: formatDateTime(rx.consentAt) },
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Linked orders" />
            <div className="p-5">
              {orders.length === 0 ? (
                <p className="text-sm text-muted">Not linked to an order yet.</p>
              ) : (
                <ul className="space-y-3">
                  {orders.map((o) => (
                    <li key={o.id} className="rounded-[var(--radius-md)] border border-line p-3">
                      <div className="flex items-center justify-between gap-2">
                        {canOrders ? (
                          <Link href={`/admin/orders/${o.id}`} className="font-mono text-[13px] font-semibold text-ink hover:underline">
                            {o.orderNumber}
                          </Link>
                        ) : (
                          <span className="font-mono text-[13px] font-semibold text-ink">{o.orderNumber}</span>
                        )}
                        <Badge tone="neutral">{ORDER_STATUS_LABELS[o.status]}</Badge>
                      </div>
                      <p className="mt-1 text-[12.5px] text-muted">
                        {formatDate(o.createdAt)} · {o.items.join(", ")}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Retention" />
            <div className="px-5 py-2">
              <DetailList
                items={[
                  { label: "Retain until", value: formatDate(rx.retainUntil) },
                  { label: "File deleted", value: rx.fileDeletedAt ? formatDate(rx.fileDeletedAt) : "No" },
                ]}
              />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
