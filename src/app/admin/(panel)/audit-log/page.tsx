import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatDateTime } from "@/lib/utils";
import { DataTable, PageHeader, Pagination, type Column } from "@/components/admin/ui";
import { FilterBar } from "@/components/admin/client";
import { Badge } from "@/components/ui/misc";
import type { Prisma } from "@/generated/prisma/client";

export const metadata: Metadata = { title: "Audit Log" };

const PAGE_SIZE = 50;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
}

function tone(action: string): "danger" | "warning" | "success" | "info" | "neutral" {
  if (/(deleted|deactivated|rejected|revoked|purge|failed|denied)/.test(action)) return "danger";
  if (/(role_changed|refund|correction|cancel)/.test(action)) return "warning";
  if (/(created|verified|accepted|activated|invited)/.test(action)) return "success";
  if (/(file_viewed|file_downloaded|login)/.test(action)) return "info";
  return "neutral";
}

/** One-line rendering of metadata. Values are already free of secrets and prescription data at write time. */
function compact(meta: Prisma.JsonValue | null): string {
  if (meta === null || meta === undefined) return "";
  if (typeof meta !== "object" || Array.isArray(meta)) return JSON.stringify(meta).slice(0, 160);
  const parts = Object.entries(meta)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  const text = parts.join(" · ");
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

export default async function AuditLogPage({ searchParams }: PageProps<"/admin/audit-log">) {
  await requireStaff("audit:view");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 60);
  const entity = one(sp.entity);
  const actorId = one(sp.actor);
  const page = Math.max(1, Number.parseInt(one(sp.page) || "1", 10) || 1);

  const where: Prisma.AuditLogWhereInput = {};
  if (q) where.OR = [{ action: { contains: q, mode: "insensitive" } }, { entityId: q }];
  if (entity) where.entityType = entity;
  if (actorId === "system") where.actorId = null;
  else if (actorId) where.actorId = actorId;

  const [total, rows, entityTypes, actors] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { name: true, email: true, role: true } } },
    }),
    db.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true }, orderBy: { entityType: "asc" } }),
    db.user.findMany({ where: { role: { not: "CUSTOMER" } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  type Row = (typeof rows)[number];
  const columns: Column<Row>[] = [
    { key: "when", header: "When", className: "whitespace-nowrap", cell: (r) => <span className="text-[13px]">{formatDateTime(r.createdAt)}</span> },
    {
      key: "actor",
      header: "Actor",
      cell: (r) =>
        r.actor ? (
          <div>
            <p className="text-[13px] font-medium text-ink">{r.actor.name}</p>
            <p className="text-[12px] text-muted">{ROLE_LABELS[r.actor.role]}</p>
          </div>
        ) : (
          <span className="text-[13px] text-muted">{r.actorId ? "Deleted user" : "System"}</span>
        ),
    },
    { key: "action", header: "Action", cell: (r) => <Badge tone={tone(r.action)} className="font-mono">{r.action}</Badge> },
    {
      key: "entity",
      header: "Entity",
      cell: (r) => (
        <div className="text-[12.5px]">
          <p className="font-medium text-ink">{r.entityType}</p>
          {r.entityId && <p className="max-w-[180px] truncate font-mono text-muted" title={r.entityId}>{r.entityId}</p>}
        </div>
      ),
    },
    { key: "details", header: "Details", cell: (r) => <span className="block max-w-[360px] truncate text-[12.5px] text-muted" title={compact(r.metadata)}>{compact(r.metadata) || "—"}</span> },
    { key: "ip", header: "IP", cell: (r) => <span className="font-mono text-[12px] text-muted">{r.ipAddress ?? "—"}</span> },
  ];

  return (
    <>
      <PageHeader title="Audit Log" description="A permanent record of sign-ins, changes and sensitive access across the admin console." />
      <FilterBar
        searchPlaceholder="Filter by action, e.g. prescription. or order.status"
        filters={[
          { name: "entity", label: "Entity", options: entityTypes.map((e) => ({ value: e.entityType, label: e.entityType })) },
          { name: "actor", label: "Actor", options: [{ value: "system", label: "System" }, ...actors.map((a) => ({ value: a.id, label: a.name }))] },
        ]}
      />
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} empty="No audit entries match these filters." />
      <Pagination page={Math.min(page, pageCount)} pageCount={pageCount} total={total} basePath="/admin/audit-log" searchParams={sp} />
    </>
  );
}
