import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { DataTable, DetailList, OrderStatusBadge, PageHeader, PaymentStatusBadge, PrescriptionStatusBadge, StatCard } from "@/components/admin/ui";
import { ContactLinks } from "@/components/admin/ops-contact";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can, canAny } from "@/lib/auth/permissions";
import { getCustomerDetail } from "@/lib/services/admin/customers";
import { getSettings } from "@/lib/services/settings";
import { formatINR } from "@/lib/money";
import { formatDate, formatDateTime, initials, maskEmail, maskPhone } from "@/lib/utils";
import { deleteCustomerNoteAction } from "../actions";
import { CustomerNoteForm, DeleteNoteButton } from "./notes-form";

export const metadata: Metadata = { title: "Customer details" };

function Panel({ title, description, children }: { title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardHeader title={title} description={description} />
      <div className="p-5">{children}</div>
    </Card>
  );
}

export default async function CustomerDetailPage({ params }: PageProps<"/admin/customers/[id]">) {
  const user = await requireStaff("customers:read");
  const { id } = await params;
  const c = await getCustomerDetail(id);
  if (!c) notFound();

  const access = {
    pii: can(user.role, "customers:pii"),
    write: can(user.role, "customers:write"),
    orders: can(user.role, "orders:read"),
    rxStatus: canAny(user.role, ["prescriptions:status", "prescriptions:read"]),
    rxRead: can(user.role, "prescriptions:read"),
  };
  const settings = access.pii ? await getSettings() : null;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/customers", label: "Customers" }}
        title={c.name}
        description={`Customer since ${formatDate(c.createdAt)}`}
        actions={c.isActive ? <Badge tone="success">Active account</Badge> : <Badge tone="danger">Deactivated</Badge>}
      />

      <section aria-label="Customer totals" className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Lifetime spend" value={formatINR(c.totalSpent)} hint={`${c.paidOrders} paid order${c.paidOrders === 1 ? "" : "s"}`} tone="gold" />
        <StatCard label="Orders placed" value={c._count.orders} hint="All statuses" />
        <StatCard label="Enquiries" value={c._count.enquiries} hint="Quotes, callbacks and contact forms" />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="orders-heading">
            <h2 id="orders-heading" className="mb-3 text-[15px] font-semibold text-ink">
              Order history
            </h2>
            <DataTable
              rows={c.orders}
              rowKey={(o) => o.id}
              empty="This customer has not placed an order yet."
              columns={[
                {
                  key: "order",
                  header: "Order",
                  cell: (o) =>
                    access.orders ? (
                      <Link href={`/admin/orders/${o.id}`} className="font-semibold text-ink hover:underline">
                        {o.orderNumber}
                      </Link>
                    ) : (
                      <span className="font-semibold text-ink">{o.orderNumber}</span>
                    ),
                },
                { key: "date", header: "Date", cell: (o) => <span className="whitespace-nowrap">{formatDate(o.createdAt)}</span> },
                { key: "items", header: "Items", align: "right", cell: (o) => o._count.items },
                { key: "total", header: "Amount", align: "right", cell: (o) => <span className="font-semibold tabular-nums text-ink">{formatINR(o.total)}</span> },
                {
                  key: "payment",
                  header: "Payment",
                  cell: (o) => (
                    <span className="inline-flex items-center gap-1.5">
                      <PaymentStatusBadge status={o.paymentStatus} />
                      <span className="text-[11.5px] text-muted">{o.paymentMethod === "COD" ? "COD" : "Online"}</span>
                    </span>
                  ),
                },
                { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} /> },
              ]}
            />
          </section>

          {access.rxStatus && (
            <Panel title="Prescriptions" description="Reference and verification status only">
              {c.prescriptions.length === 0 ? (
                <p className="text-sm text-muted">No prescriptions on file.</p>
              ) : (
                <ul className="-my-2 divide-y divide-line">
                  {c.prescriptions.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <div>
                        {access.rxRead ? (
                          <Link href={`/admin/prescriptions/${p.id}`} className="font-mono text-[13px] font-semibold text-ink hover:underline">
                            {p.reference}
                          </Link>
                        ) : (
                          <span className="font-mono text-[13px] font-semibold text-ink">{p.reference}</span>
                        )}
                        <p className="text-[12px] text-muted">
                          {p.source === "UPLOAD" ? "Uploaded file" : "Entered manually"} · {formatDate(p.createdAt)}
                        </p>
                      </div>
                      <PrescriptionStatusBadge status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          <Panel title="Support notes" description="Internal notes about this customer, visible to staff only">
            <div className="space-y-5">
              {access.write && <CustomerNoteForm customerId={c.id} />}
              {c.customerNotesAbout.length === 0 ? (
                <p className="text-sm text-muted">No notes yet.</p>
              ) : (
                <ul className="space-y-3">
                  {c.customerNotesAbout.map((n) => (
                    <li key={n.id} className="rounded-[var(--radius-md)] border border-line bg-cream/60 px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[12.5px] text-muted">
                          <span className="font-semibold text-ink">{n.author?.name ?? "Former staff member"}</span> · {formatDateTime(n.createdAt)}
                        </p>
                        {access.write && <DeleteNoteButton action={deleteCustomerNoteAction.bind(null, n.id)} />}
                      </div>
                      <p className="mt-1.5 whitespace-pre-line text-[13.5px] text-ink-3">{n.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        </div>

        <aside className="min-w-0 space-y-6">
          <Panel title="Profile">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-full bg-ink text-sm font-semibold text-gold" aria-hidden>
                {initials(c.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{c.name}</p>
                <p className="text-[12.5px] text-muted">{c.emailVerified ? "Email verified" : "Email not verified"}</p>
              </div>
            </div>
            <DetailList
              items={[
                { label: "Email", value: <span className="break-all">{access.pii ? c.email : maskEmail(c.email)}</span> },
                { label: "Phone", value: c.phone ? (access.pii ? c.phone : maskPhone(c.phone)) : "—" },
                { label: "Joined", value: formatDate(c.createdAt) },
                { label: "Last login", value: c.lastLoginAt ? formatDateTime(c.lastLoginAt) : "Never" },
                { label: "Marketing emails", value: c.marketingOptIn ? "Opted in" : "Not opted in" },
                { label: "Account", value: c.isActive ? "Active" : "Deactivated" },
              ]}
            />
            {access.pii && settings && (
              <ContactLinks className="mt-4" phone={c.phone} email={c.email} whatsappMessage={`Hello from ${settings.businessName}.`} />
            )}
          </Panel>

          <Panel title="Addresses" description={access.pii ? `${c.addresses.length} saved` : undefined}>
            {!access.pii ? (
              <p className="inline-flex items-center gap-1.5 text-sm text-muted">
                <Lock className="size-3.5" /> Addresses are hidden for your role.
              </p>
            ) : c.addresses.length === 0 ? (
              <p className="text-sm text-muted">No saved addresses.</p>
            ) : (
              <ul className="space-y-3">
                {c.addresses.map((a) => (
                  <li key={a.id} className="rounded-[var(--radius-md)] border border-line px-4 py-3 text-[13.5px] leading-relaxed text-ink-3">
                    <p className="mb-1 flex items-center gap-2 font-semibold text-ink">
                      {a.label || a.fullName} {a.isDefault && <Badge tone="gold">Default</Badge>}
                    </p>
                    <p>{a.fullName} · {a.phone}</p>
                    <p>{[a.line1, a.line2].filter(Boolean).join(", ")}</p>
                    {a.landmark && <p>Landmark: {a.landmark}</p>}
                    <p>
                      {a.city}, {a.state} {a.pincode}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}
