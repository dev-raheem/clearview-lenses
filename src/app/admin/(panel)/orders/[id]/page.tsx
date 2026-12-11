import { whatsappMessages } from "@/lib/whatsapp";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Lock } from "lucide-react";
import { DataTable, DetailList, OrderStatusBadge, PageHeader, PaymentStatusBadge, PrescriptionStatusBadge } from "@/components/admin/ui";
import { ContactLinks, Timeline } from "@/components/admin/ops-contact";
import { LENS_TYPE_LABELS, PaymentRecordBadge, SHIPMENT_STATUS_LABELS } from "@/components/admin/ops-badges";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getOrderDetail, type OrderDetail } from "@/lib/services/admin/orders";
import { getSettings } from "@/lib/services/settings";
import { ORDER_STATUS_LABELS, ORDER_TRANSITIONS } from "@/lib/orders/status";
import { formatINR } from "@/lib/money";
import { formatDateTime, maskEmail, maskPhone } from "@/lib/utils";
import { OrderNoteForm, StatusForm, TrackingForm } from "./order-forms";

export const metadata: Metadata = { title: "Order details" };

const AUDIT_LABELS: Record<string, string> = {
  "order.placed": "Order placed",
  "order.status_changed": "Status changed",
  "order.note_added": "Internal note added",
  "order.tracking_updated": "Tracking updated",
  "order.prescription_attached": "Prescription attached",
  "payment.captured": "Payment captured",
  "payment.refunded": "Payment refunded",
  "payment.amount_mismatch": "Payment amount mismatch",
  "payment.signature_invalid": "Invalid payment signature",
};

function auditLabel(action: string) {
  return AUDIT_LABELS[action] ?? action.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function Panel({ title, description, action, children }: { title: string; description?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <CardHeader title={title} description={description} action={action} />
      <div className="p-5">{children}</div>
    </Card>
  );
}

export default async function OrderDetailPage({ params }: PageProps<"/admin/orders/[id]">) {
  const user = await requireStaff("orders:read");
  const { id } = await params;
  const order = await getOrderDetail(id);
  if (!order) notFound();

  const access = {
    write: can(user.role, "orders:write"),
    pii: can(user.role, "customers:pii"),
    customers: can(user.role, "customers:read"),
    rxRead: can(user.role, "prescriptions:read"),
    products: can(user.role, "products:read"),
    auditIp: can(user.role, "audit:view"),
  };
  const settings = await getSettings();
  const transitions = ORDER_TRANSITIONS[order.status].map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }));

  return (
    <>
      <PageHeader
        back={{ href: "/admin/orders", label: "Orders" }}
        title={`Order ${order.orderNumber}`}
        description={`Placed ${formatDateTime(order.createdAt)} · ${order.paymentMethod === "COD" ? "Cash on Delivery" : "Online payment (Razorpay)"}`}
        actions={
          <>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <ItemsPanel order={order} rxRead={access.rxRead} products={access.products} />
          <PaymentsPanel order={order} />

          <Panel title="Status history" description="Every status change, newest first">
            <Timeline
              items={order.statusHistory.map((h) => ({
                id: h.id,
                title: (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {h.fromStatus ? `${ORDER_STATUS_LABELS[h.fromStatus]} → ` : ""}
                    {ORDER_STATUS_LABELS[h.toStatus]}
                  </span>
                ),
                meta: `${formatDateTime(h.createdAt)} · ${h.changedBy?.name ?? "System"}`,
                body: h.note ?? undefined,
              }))}
              empty="No status changes recorded yet."
            />
          </Panel>

          <Panel title="Internal notes" description="Staff-only notes about this order">
            <div className="space-y-5">
              {access.write && <OrderNoteForm orderId={order.id} />}
              <Timeline
                items={order.notes.map((n) => ({ id: n.id, title: n.author?.name ?? "Former staff member", meta: formatDateTime(n.createdAt), body: n.body }))}
                empty="No internal notes yet."
              />
            </div>
          </Panel>

          <Panel title="Activity log" description="Audit entries recorded for this order">
            <Timeline
              items={order.auditLogs.map((a) => ({
                id: a.id,
                title: auditLabel(a.action),
                meta: `${formatDateTime(a.createdAt)} · ${a.actor?.name ?? "System"}${access.auditIp && a.ipAddress ? ` · ${a.ipAddress}` : ""}`,
              }))}
              empty="No activity recorded yet."
            />
          </Panel>
        </div>

        <aside className="min-w-0 space-y-6">
          <Panel title="Update status" description={`Currently ${ORDER_STATUS_LABELS[order.status]}`}>
            {access.write ? (
              <StatusForm orderId={order.id} options={transitions} hasTracking={Boolean(order.shipment?.trackingNumber)} />
            ) : (
              <p className="text-sm text-muted">You can view this order but not change it.</p>
            )}
          </Panel>

          <CustomerPanel order={order} access={access} businessName={settings.businessName} />

          <Panel title="Shipping & tracking" description={order.shipment ? SHIPMENT_STATUS_LABELS[order.shipment.status] : "Not shipped yet"}>
            {order.shipment && (order.shipment.shippedAt || order.shipment.deliveredAt) && (
              <DetailList
                className="mb-4"
                items={[
                  { label: "Shipped", value: formatDateTime(order.shipment.shippedAt) },
                  { label: "Delivered", value: formatDateTime(order.shipment.deliveredAt) },
                ]}
              />
            )}
            {access.write ? (
              <TrackingForm
                orderId={order.id}
                initial={{ carrier: order.shipment?.carrier ?? "", trackingNumber: order.shipment?.trackingNumber ?? "", trackingUrl: order.shipment?.trackingUrl ?? "" }}
              />
            ) : (
              <DetailList
                items={[
                  { label: "Courier", value: order.shipment?.carrier ?? "—" },
                  { label: "Tracking number", value: order.shipment?.trackingNumber ?? "—" },
                  {
                    label: "Tracking link",
                    value: order.shipment?.trackingUrl ? (
                      <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-gold-deep hover:underline">
                        Open <ExternalLink className="size-3.5" />
                      </a>
                    ) : (
                      "—"
                    ),
                  },
                ]}
              />
            )}
          </Panel>

          <Panel title="Order summary">
            <DetailList
              items={[
                { label: "Subtotal", value: formatINR(order.subtotal) },
                {
                  label: order.couponCode ? `Discount (${order.couponCode})` : "Discount",
                  value: order.discount ? `− ${formatINR(order.discount)}` : "—",
                },
                { label: "Shipping", value: order.shippingFee ? formatINR(order.shippingFee) : "Free" },
                ...(order.taxIncluded ? [{ label: "Tax included", value: formatINR(order.taxIncluded) }] : []),
                { label: "Total", value: <span className="text-base font-bold">{formatINR(order.total)}</span> },
                { label: "Paid at", value: formatDateTime(order.paidAt) },
              ]}
            />
          </Panel>
        </aside>
      </div>
    </>
  );
}

function ItemsPanel({ order, rxRead, products }: { order: OrderDetail; rxRead: boolean; products: boolean }) {
  const qty = order.items.reduce((a, i) => a + i.quantity, 0);
  return (
    <Panel title="Items" description={`${qty} item${qty === 1 ? "" : "s"}`}>
      <ul className="-my-3 divide-y divide-line">
        {order.items.map((item) => (
          <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-ink">
                {products && item.productId ? (
                  <Link href={`/admin/products/${item.productId}`} className="hover:underline">
                    {item.productName}
                  </Link>
                ) : (
                  item.productName
                )}
              </p>
              <p className="mt-0.5 text-[13px] text-muted">
                {item.brandName} · {LENS_TYPE_LABELS[item.lensType]} · SKU {item.productSku}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {item.indexLabel && <Badge>Index {item.indexLabel}</Badge>}
                {item.coatingLabel && <Badge>{item.coatingLabel}</Badge>}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="text-muted">Prescription:</span>
                {item.prescription ? (
                  <>
                    {rxRead ? (
                      <Link href={`/admin/prescriptions/${item.prescription.id}`} className="font-mono text-[12.5px] font-semibold text-ink hover:underline">
                        {item.prescription.reference}
                      </Link>
                    ) : (
                      <span className="font-mono text-[12.5px] font-semibold text-ink">{item.prescription.reference}</span>
                    )}
                    <PrescriptionStatusBadge status={item.prescription.status} />
                  </>
                ) : (
                  <>
                    <PrescriptionStatusBadge status={null} />
                    {item.prescriptionMode === "LATER" && <span className="text-muted">Customer chose to send it later</span>}
                  </>
                )}
              </div>
            </div>
            <div className="shrink-0 text-left sm:text-right">
              <p className="font-semibold tabular-nums text-ink">{formatINR(item.lineTotal)}</p>
              <p className="text-[12.5px] tabular-nums text-muted">
                {item.quantity} × {formatINR(item.unitPrice)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function PaymentsPanel({ order }: { order: OrderDetail }) {
  return (
    <section aria-labelledby="payments-heading" className="min-w-0">
      <h2 id="payments-heading" className="mb-3 text-[15px] font-semibold text-ink">
        Payments
      </h2>
      <DataTable
        rows={order.payments}
        rowKey={(p) => p.id}
        empty="No payment attempts recorded."
        columns={[
          { key: "provider", header: "Provider", cell: (p) => (p.provider === "COD" ? "Cash on Delivery" : "Razorpay") },
          {
            key: "ids",
            header: "Reference",
            cell: (p) => (
              <div className="font-mono text-[12px] leading-relaxed">
                <p>{p.providerOrderId ?? "—"}</p>
                {p.providerPaymentId && <p className="text-muted">{p.providerPaymentId}</p>}
              </div>
            ),
          },
          { key: "status", header: "Status", cell: (p) => <PaymentRecordBadge status={p.status} /> },
          { key: "method", header: "Method", cell: (p) => p.method ?? "—" },
          {
            key: "amount",
            header: "Amount",
            align: "right",
            cell: (p) => (
              <div className="tabular-nums">
                <p className="font-semibold text-ink">{formatINR(p.amount)}</p>
                {p.refundedAmount > 0 && <p className="text-[12px] text-muted">Refunded {formatINR(p.refundedAmount)}</p>}
              </div>
            ),
          },
          {
            key: "error",
            header: "Error",
            cell: (p) =>
              p.errorCode || p.errorDescription ? (
                <span className="block max-w-[220px] text-[12.5px] text-danger" title={p.errorDescription ?? undefined}>
                  {[p.errorCode, p.errorDescription].filter(Boolean).join(": ")}
                </span>
              ) : (
                "—"
              ),
          },
          { key: "date", header: "Updated", cell: (p) => <span className="whitespace-nowrap text-[12.5px]">{formatDateTime(p.verifiedAt ?? p.updatedAt)}</span> },
        ]}
      />
    </section>
  );
}

function CustomerPanel({ order, access, businessName }: { order: OrderDetail; access: { pii: boolean; customers: boolean }; businessName: string }) {
  const addressLines = [order.shipLine1, order.shipLine2, order.shipLandmark ? `Landmark: ${order.shipLandmark}` : null].filter(Boolean) as string[];
  return (
    <Panel
      title="Customer & delivery"
      action={
        access.customers && order.user ? (
          <Link href={`/admin/customers/${order.user.id}`} className="text-[13px] font-semibold text-gold-deep hover:text-ink">
            View customer
          </Link>
        ) : undefined
      }
    >
      <p className="font-semibold text-ink">{order.shipName}</p>
      <p className="mt-0.5 text-[13px] text-muted">{order.user ? "Registered customer" : "Guest checkout"}</p>
      <DetailList
        className="mt-3"
        items={[
          { label: "Phone", value: access.pii ? order.shipPhone : maskPhone(order.shipPhone) },
          { label: "Email", value: <span className="break-all">{access.pii ? order.shipEmail : maskEmail(order.shipEmail)}</span> },
        ]}
      />
      <div className="mt-4 rounded-[var(--radius-md)] bg-cream px-4 py-3 text-[13.5px] leading-relaxed text-ink-3">
        <p className="mb-1 text-[11.5px] font-semibold uppercase tracking-wider text-muted">Delivery address</p>
        {access.pii ? (
          addressLines.map((l) => <p key={l}>{l}</p>)
        ) : (
          <p className="inline-flex items-center gap-1.5 text-muted">
            <Lock className="size-3.5" /> Street address hidden for your role
          </p>
        )}
        <p>
          {order.shipCity}, {order.shipState} {order.shipPincode}
        </p>
      </div>
      {order.customerNotes && (
        <div className="mt-3 text-[13px]">
          <p className="text-[11.5px] font-semibold uppercase tracking-wider text-muted">Customer instructions</p>
          <p className="mt-1 whitespace-pre-line text-ink-3">{order.customerNotes}</p>
        </div>
      )}
      {access.pii && <ContactLinks className="mt-4" phone={order.shipPhone} email={order.shipEmail} whatsappMessage={whatsappMessages.staffOrder(businessName, order.orderNumber)} />}
    </Panel>
  );
}
