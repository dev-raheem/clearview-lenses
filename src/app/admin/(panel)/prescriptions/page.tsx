import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ClipboardCheck, FileClock, Inbox } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { PRESCRIPTION_STATUS_LABELS } from "@/lib/orders/status";
import { formatDate } from "@/lib/utils";
import { DataTable, PageHeader, Pagination, PrescriptionStatusBadge, StatCard, type Column } from "@/components/admin/ui";
import { FilterBar } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import type { Prisma } from "@/generated/prisma/client";
import type { PrescriptionStatus } from "@/generated/prisma/enums";

export const metadata: Metadata = { title: "Prescriptions" };

const PAGE_SIZE = 25;
const STATUSES = Object.keys(PRESCRIPTION_STATUS_LABELS) as PrescriptionStatus[];
const OPEN: PrescriptionStatus[] = ["PENDING", "UNDER_REVIEW", "REQUIRES_CORRECTION"];

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

function fileKind(rx: { source: string; fileMimeType: string | null; fileDeletedAt: Date | null; fileKey: string | null }) {
  if (rx.source === "MANUAL") return { label: "Manual", tone: "neutral" as const };
  if (rx.fileDeletedAt || !rx.fileKey) return { label: "File purged", tone: "neutral" as const };
  if (rx.fileMimeType === "application/pdf") return { label: "PDF", tone: "info" as const };
  return { label: "Image", tone: "gold" as const };
}

export default async function PrescriptionsPage({ searchParams }: PageProps<"/admin/prescriptions">) {
  const actor = await requireStaff("prescriptions:read");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const statusParam = one(sp.status);
  const assigned = one(sp.assigned);
  const page = Math.max(1, Number.parseInt(one(sp.page) || "1", 10) || 1);

  const where: Prisma.PrescriptionWhereInput = {};
  if (q) {
    where.OR = [{ reference: { contains: q, mode: "insensitive" } }, { customerName: { contains: q, mode: "insensitive" } }];
  }
  if (statusParam === "open") where.status = { in: OPEN };
  else if ((STATUSES as string[]).includes(statusParam)) where.status = statusParam as PrescriptionStatus;
  if (assigned === "me") where.assignedToId = actor.id;
  else if (assigned === "unassigned") where.assignedToId = null;

  const [total, rows, counts, mine] = await Promise.all([
    db.prescription.count({ where }),
    db.prescription.findMany({
      where,
      // Enum order puts PENDING first; within a status the oldest submission comes first.
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        reference: true,
        customerName: true,
        source: true,
        fileKey: true,
        fileMimeType: true,
        fileDeletedAt: true,
        status: true,
        createdAt: true,
        assignedTo: { select: { id: true, name: true } },
        orderItems: { select: { order: { select: { id: true, orderNumber: true } } } },
      },
    }),
    db.prescription.groupBy({ by: ["status"], _count: { _all: true } }),
    db.prescription.count({ where: { assignedToId: actor.id, status: { in: OPEN } } }),
  ]);
  const count = (s: PrescriptionStatus) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    {
      key: "ref",
      header: "Reference",
      cell: (r) => (
        <Link href={`/admin/prescriptions/${r.id}`} className="font-mono text-[13px] font-semibold text-ink hover:underline">
          {r.reference}
        </Link>
      ),
    },
    { key: "customer", header: "Customer", cell: (r) => <span className="font-medium text-ink">{r.customerName}</span> },
    {
      key: "orders",
      header: "Order ID(s)",
      cell: (r) => {
        const orders = [...new Map(r.orderItems.map((i) => [i.order.id, i.order])).values()];
        if (orders.length === 0) return <span className="text-muted">—</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {orders.map((o) => (
              <span key={o.id} className="font-mono text-[12.5px]">
                {o.orderNumber}
              </span>
            ))}
          </div>
        );
      },
    },
    { key: "date", header: "Submitted", cell: (r) => formatDate(r.createdAt) },
    {
      key: "type",
      header: "File type",
      cell: (r) => {
        const k = fileKind(r);
        return <Badge tone={k.tone}>{k.label}</Badge>;
      },
    },
    { key: "status", header: "Verification", cell: (r) => <PrescriptionStatusBadge status={r.status} /> },
    {
      key: "assigned",
      header: "Assigned to",
      cell: (r) => (r.assignedTo ? <span>{r.assignedTo.id === actor.id ? "You" : r.assignedTo.name}</span> : <span className="text-muted">Unassigned</span>),
    },
    {
      key: "action",
      header: <span className="sr-only">Action</span>,
      align: "right",
      cell: (r) => (
        <Button asChild size="sm" variant={OPEN.includes(r.status) ? "primary" : "outline"}>
          <Link href={`/admin/prescriptions/${r.id}`}>{OPEN.includes(r.status) ? "Review" : "View"}</Link>
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Prescriptions" description="Every prescription is checked by a qualified person against the original before lenses go into production." />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending" value={count("PENDING")} icon={<Inbox />} tone={count("PENDING") > 0 ? "warning" : "default"} hint="Waiting for a first review" />
        <StatCard label="Under review" value={count("UNDER_REVIEW")} icon={<FileClock />} />
        <StatCard label="Awaiting customer" value={count("REQUIRES_CORRECTION")} icon={<AlertTriangle />} hint="Correction requested" />
        <StatCard label="Assigned to you" value={mine} icon={<ClipboardCheck />} tone="gold" hint="Open items in your queue" />
      </div>

      <FilterBar
        searchPlaceholder="Search by reference or customer name"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [{ value: "open", label: "Open queue" }, ...STATUSES.map((s) => ({ value: s, label: PRESCRIPTION_STATUS_LABELS[s] }))],
          },
          {
            name: "assigned",
            label: "Assigned",
            options: [
              { value: "me", label: "Assigned to me" },
              { value: "unassigned", label: "Unassigned" },
            ],
          },
        ]}
      />

      <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} empty={q || statusParam || assigned ? "No prescriptions match these filters." : "No prescriptions have been submitted yet."} />
      <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} total={total} basePath="/admin/prescriptions" searchParams={sp} />
    </>
  );
}
