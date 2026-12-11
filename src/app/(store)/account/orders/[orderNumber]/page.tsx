import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, CheckCircle2, CreditCard, ExternalLink, MessageCircle, Phone, Truck, XCircle } from "lucide-react";
import { AccountHeader, Section } from "@/components/account/ui";
import { Thumb } from "@/components/account/thumb";
import { AttachPrescription, CancelOrderButton, type AttachOption } from "@/components/account/order-actions";
import { OrderStatusBadge, PaymentStatusBadge, PrescriptionStatusBadge } from "@/components/admin/ui";
import { RazorpayPayButton } from "@/components/store/razorpay-pay-button";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { CUSTOMER_STEPS, ORDER_STATUS_LABELS, PRESCRIPTION_STATUS_LABELS, customerStepIndex } from "@/lib/orders/status";
import { getOrderForUser } from "@/lib/services/orders";
import { getSettings } from "@/lib/services/settings";
import { whatsappLink, whatsappMessages } from "@/lib/whatsapp";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import type { OrderStatus } from "@/generated/prisma/enums";

export async function generateMetadata({ params }: PageProps<"/account/orders/[orderNumber]">): Promise<Metadata> {
  const { orderNumber } = await params;
  return { title: `Order ${orderNumber.slice(0, 40)}` };
}

const ATTACHABLE: OrderStatus[] = ["PENDING", "PAYMENT_PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW"];
const CUSTOMER_CANCELLABLE: OrderStatus[] = ["PENDING", "PAYMENT_PENDING", "PAID", "PRESCRIPTION_PENDING", "PRESCRIPTION_UNDER_REVIEW", "PRESCRIPTION_VERIFIED"];
const CLOSED: OrderStatus[] = ["CANCELLED", "RETURNED", "REFUNDED"];

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export default async function AccountOrderPage({ params, searchParams }: PageProps<"/account/orders/[orderNumber]">) {
  const { orderNumber: rawNumber } = await params;
  const orderNumber = decodeURIComponent(rawNumber).slice(0, 40);
  const user = await requireUser(`/account/orders/${encodeURIComponent(orderNumber)}`);
  const sp = await searchParams;

  const order = await getOrderForUser(user.id, orderNumber);
  if (!order) notFound();

  const productIds = order.items.map((i) => i.productId).filter((v): v is string => Boolean(v));
  const [settings, products, prescriptions] = await Promise.all([
    getSettings(),
    productIds.length ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, requiresPrescription: true } }) : Promise.resolve([]),
    ATTACHABLE.includes(order.status)
      ? db.prescription.findMany({
          where: { userId: user.id, status: { not: "REJECTED" } },
          orderBy: { createdAt: "desc" },
          select: { id: true, reference: true, status: true, createdAt: true, customerName: true },
          take: 50,
        })
      : Promise.resolve([]),
  ]);
  const requiresRx = new Map(products.map((p) => [p.id, p.requiresPrescription]));
  // Items whose product was removed keep their prescription requirement if they already carry one.
  const needsRx = (item: (typeof order.items)[number]) => (item.productId ? (requiresRx.get(item.productId) ?? true) : Boolean(item.prescriptionId) || item.prescriptionMode !== null);

  const attachOptions: AttachOption[] = prescriptions.map((rx) => ({
    id: rx.id,
    label: `${rx.reference} · ${rx.customerName} · ${PRESCRIPTION_STATUS_LABELS[rx.status]} · ${formatDate(rx.createdAt)}`,
  }));
  const newRxHref = `/account/prescriptions/new?next=${encodeURIComponent(`/account/orders/${order.orderNumber}`)}`;

  const closed = CLOSED.includes(order.status);
  const step = customerStepIndex(order.status, order.paymentStatus, order.paymentMethod);
  const paymentDue = order.paymentMethod === "RAZORPAY" && order.paymentStatus !== "PAID" && order.paymentStatus !== "REFUNDED" && order.paymentStatus !== "PARTIALLY_REFUNDED" && !closed;
  const canCancel = CUSTOMER_CANCELLABLE.includes(order.status);
  const paidOnline = order.paymentMethod === "RAZORPAY" && order.paymentStatus === "PAID";
  const missingRx = order.items.filter((i) => needsRx(i) && (!i.prescription || i.prescription.status === "REQUIRES_CORRECTION" || i.prescription.status === "REJECTED"));
  const waLink = settings.whatsappNumber ? whatsappLink(settings.whatsappNumber, whatsappMessages.order(order.orderNumber)) : null;
  const trackingUrl = safeHttpUrl(order.shipment?.trackingUrl);
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <div className="space-y-6">
      <AccountHeader
        back={{ href: "/account/orders", label: "All orders" }}
        title={`Order ${order.orderNumber}`}
        description={`Placed on ${formatDateTime(order.createdAt)} · ${itemCount} item${itemCount === 1 ? "" : "s"}`}
        actions={<OrderStatusBadge status={order.status} />}
      />

      {sp.placed === "1" && (
        <FormAlert tone="success">
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Thank you – your order has been placed.
              {paymentDue && " Please complete the payment below to confirm it."}
              {!paymentDue && missingRx.length > 0 && " Add your prescription below so our optician can verify it."}
            </span>
          </span>
        </FormAlert>
      )}

      {paymentDue && (
        <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-gold/40 bg-gold-soft/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CreditCard className="mt-0.5 size-5 shrink-0 text-gold-deep" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-ink">{order.paymentStatus === "FAILED" ? "Your last payment attempt failed" : "Payment pending"}</p>
              <p className="text-[13px] text-ink-3">Pay {formatINR(order.total)} securely with Razorpay to confirm your order.</p>
            </div>
          </div>
          <RazorpayPayButton orderNumber={order.orderNumber} autoOpen={sp.pay === "1"} variant="gold">
            Pay {formatINR(order.total)}
          </RazorpayPayButton>
        </div>
      )}

      {/* Progress */}
      {closed ? (
        <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-danger/20 bg-danger-soft px-5 py-4" role="status">
          <XCircle className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
          <div>
            <p className="text-sm font-semibold text-ink">This order was {ORDER_STATUS_LABELS[order.status].toLowerCase()}</p>
            <p className="text-[13px] text-ink-3">
              {order.status === "CANCELLED" && order.cancelledAt && `Cancelled on ${formatDateTime(order.cancelledAt)}. `}
              {order.status === "CANCELLED" && paidOnline && "Your refund will be issued to the original payment method."}
              {order.status === "REFUNDED" && "The refund has been issued to your original payment method."}
              {order.status === "RETURNED" && "We have received your return. Any refund due will be issued to the original payment method."}
            </p>
          </div>
        </div>
      ) : (
        <section aria-label="Order progress" className="rounded-[var(--radius-lg)] border border-line bg-white px-5 py-6">
          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-6 sm:gap-0">
            {CUSTOMER_STEPS.map((s, i) => {
              const done = i <= step;
              const current = i === step + 1 || (step === CUSTOMER_STEPS.length - 1 && i === step);
              return (
                <li key={s.key} className="relative flex items-center gap-3 sm:flex-col sm:gap-2 sm:text-center" aria-current={i === step ? "step" : undefined}>
                  {i > 0 && <span aria-hidden className={cn("absolute right-1/2 top-4 hidden h-0.5 w-full -translate-y-1/2 sm:block", i <= step ? "bg-gold" : "bg-line")} />}
                  <span
                    className={cn(
                      "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
                      done ? "border-gold bg-gold text-ink" : current ? "border-ink bg-white text-ink" : "border-line bg-white text-muted",
                    )}
                  >
                    {done ? <Check className="size-4" aria-hidden /> : i + 1}
                  </span>
                  <span className={cn("text-[13px] font-medium sm:text-[12px]", done ? "text-ink" : current ? "text-ink" : "text-muted")}>
                    {s.label}
                    {done && <span className="sr-only"> (completed)</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-5 border-t border-line pt-4 text-[13px] text-ink-3">
            Current status: <span className="font-semibold text-ink">{ORDER_STATUS_LABELS[order.status]}</span>
            {order.deliveredAt && ` · Delivered on ${formatDate(order.deliveredAt)}`}
          </p>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {/* Items */}
          <Section title="Items" className="[&>div:last-child]:p-0">
            <ul className="divide-y divide-line">
              {order.items.map((item) => {
                const rxNeeded = needsRx(item);
                const rx = item.prescription;
                const canAttach = rxNeeded && ATTACHABLE.includes(order.status) && (!rx || rx.status === "PENDING" || rx.status === "REQUIRES_CORRECTION" || rx.status === "REJECTED");
                return (
                  <li key={item.id} className="px-5 py-4">
                    <div className="flex gap-4">
                      <Thumb src={item.imageUrl} className="size-16" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            {item.productSlug ? (
                              <Link href={`/lenses/${item.productSlug}`} className="text-sm font-semibold text-ink hover:underline">
                                {item.productName}
                              </Link>
                            ) : (
                              <p className="text-sm font-semibold text-ink">{item.productName}</p>
                            )}
                            <p className="mt-0.5 text-[12.5px] text-muted">{[item.brandName, item.indexLabel && `Index ${item.indexLabel}`, item.coatingLabel].filter(Boolean).join(" · ")}</p>
                          </div>
                          <div className="text-right">
                            <p className="font-display text-sm font-bold text-ink">{formatINR(item.lineTotal)}</p>
                            <p className="text-[12px] text-muted">
                              {item.quantity} × {formatINR(item.unitPrice)}
                            </p>
                          </div>
                        </div>
                        {rxNeeded && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                            <span className="text-muted">Prescription:</span>
                            <PrescriptionStatusBadge status={rx?.status ?? null} />
                            {rx && <span className="font-medium text-ink-3">{rx.reference}</span>}
                            {!rx && item.prescriptionMode === "LATER" && <span className="text-muted">You chose to send it after ordering.</span>}
                          </div>
                        )}
                        {rx?.status === "REQUIRES_CORRECTION" && rx.customerMessage && (
                          <p className="mt-2 rounded-[var(--radius-md)] bg-warning-soft px-3 py-2 text-[13px] text-ink-3">
                            <span className="font-semibold text-ink">Optician&apos;s note:</span> {rx.customerMessage}{" "}
                            <Link href={`/account/prescriptions/${rx.id}/edit?next=${encodeURIComponent(`/account/orders/${order.orderNumber}`)}`} className="font-semibold text-gold-deep underline">
                              Update it
                            </Link>
                          </p>
                        )}
                        {rx?.status === "REJECTED" && rx.customerMessage && (
                          <p className="mt-2 rounded-[var(--radius-md)] bg-danger-soft px-3 py-2 text-[13px] text-ink-3">
                            <span className="font-semibold text-ink">Optician&apos;s note:</span> {rx.customerMessage}
                          </p>
                        )}
                        {canAttach && (
                          <AttachPrescription
                            orderNumber={order.orderNumber}
                            itemId={item.id}
                            options={attachOptions.filter((o) => o.id !== rx?.id)}
                            newHref={newRxHref}
                            replacing={Boolean(rx)}
                          />
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>

          {/* Shipment */}
          {order.shipment && (order.shipment.carrier || order.shipment.trackingNumber || order.shipment.shippedAt) && (
            <Section title="Shipment">
              <div className="flex items-start gap-3">
                <Truck className="mt-0.5 size-5 shrink-0 text-gold-deep" aria-hidden />
                <dl className="grid flex-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  {order.shipment.carrier && (
                    <div>
                      <dt className="text-[12px] text-muted">Courier</dt>
                      <dd className="font-medium text-ink">{order.shipment.carrier}</dd>
                    </div>
                  )}
                  {order.shipment.trackingNumber && (
                    <div>
                      <dt className="text-[12px] text-muted">Tracking number</dt>
                      <dd className="font-medium text-ink">{order.shipment.trackingNumber}</dd>
                    </div>
                  )}
                  {order.shipment.shippedAt && (
                    <div>
                      <dt className="text-[12px] text-muted">Shipped</dt>
                      <dd className="font-medium text-ink">{formatDateTime(order.shipment.shippedAt)}</dd>
                    </div>
                  )}
                  {order.shipment.deliveredAt && (
                    <div>
                      <dt className="text-[12px] text-muted">Delivered</dt>
                      <dd className="font-medium text-ink">{formatDateTime(order.shipment.deliveredAt)}</dd>
                    </div>
                  )}
                </dl>
              </div>
              {trackingUrl && (
                <Button asChild variant="outline" size="sm" className="mt-4">
                  <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
                    Track with courier <ExternalLink aria-hidden />
                  </a>
                </Button>
              )}
            </Section>
          )}

          {/* History */}
          {order.statusHistory.length > 0 && (
            <Section title="Order history">
              <ol className="relative space-y-4 border-l border-line pl-5">
                {[...order.statusHistory].reverse().map((h) => (
                  <li key={h.id} className="relative">
                    <span aria-hidden className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-gold ring-4 ring-white" />
                    <p className="text-sm font-semibold text-ink">{ORDER_STATUS_LABELS[h.toStatus]}</p>
                    <p className="text-[12.5px] text-muted">{formatDateTime(h.createdAt)}</p>
                    {h.note && <p className="mt-1 text-[13px] text-ink-3">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </Section>
          )}
        </div>

        <div className="space-y-6">
          {/* Summary */}
          <Section title="Price summary">
            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-medium text-ink">{formatINR(order.subtotal)}</dd>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt>
                  <dd className="font-medium text-success">−{formatINR(order.discount)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Shipping</dt>
                <dd className="font-medium text-ink">{order.shippingFee > 0 ? formatINR(order.shippingFee) : "Free"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-line pt-3">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-lg font-bold text-ink">{formatINR(order.total)}</dd>
              </div>
              {order.taxIncluded > 0 && <p className="text-[12px] text-muted">{settings.pricesIncludeTax ? "Includes" : "Including"} GST of {formatINR(order.taxIncluded)}</p>}
            </dl>
          </Section>

          {/* Payment */}
          <Section title="Payment">
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Method</dt>
                <dd className="font-medium text-ink">{order.paymentMethod === "COD" ? "Cash on delivery" : "Online (Razorpay)"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Status</dt>
                <dd>
                  <PaymentStatusBadge status={order.paymentStatus} />
                </dd>
              </div>
              {order.paidAt && (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted">Paid on</dt>
                  <dd className="font-medium text-ink">{formatDateTime(order.paidAt)}</dd>
                </div>
              )}
            </dl>
            {order.paymentMethod === "COD" && order.paymentStatus === "PENDING" && !closed && <p className="mt-3 text-[12.5px] text-muted">Please keep {formatINR(order.total)} ready at delivery.</p>}
          </Section>

          {/* Address */}
          <Section title="Delivery address">
            <address className="text-sm not-italic leading-relaxed text-ink-3">
              <span className="font-semibold text-ink">{order.shipName}</span>
              <br />
              {order.shipLine1}
              {order.shipLine2 && (
                <>
                  <br />
                  {order.shipLine2}
                </>
              )}
              {order.shipLandmark && (
                <>
                  <br />
                  Landmark: {order.shipLandmark}
                </>
              )}
              <br />
              {order.shipCity}, {order.shipState} {order.shipPincode}
              <br />
              {order.shipPhone}
            </address>
          </Section>

          {/* Help */}
          <Section title="Need help?">
            <p className="text-[13px] text-ink-3">Questions about this order? Mention {order.orderNumber} when you contact us.</p>
            <div className="mt-4 flex flex-col gap-2">
              {waLink && (
                <Button asChild variant="outline" size="sm">
                  <a href={waLink} target="_blank" rel="noopener noreferrer">
                    <MessageCircle aria-hidden /> Chat on WhatsApp
                  </a>
                </Button>
              )}
              {settings.phone && (
                <Button asChild variant="outline" size="sm">
                  <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>
                    <Phone aria-hidden /> Call {settings.phone}
                  </a>
                </Button>
              )}
              {settings.email && (
                <Button asChild variant="ghost" size="sm">
                  <a href={`mailto:${settings.email}?subject=${encodeURIComponent(`Order ${order.orderNumber}`)}`}>Email {settings.email}</a>
                </Button>
              )}
              {canCancel && <CancelOrderButton orderNumber={order.orderNumber} paidOnline={paidOnline} />}
            </div>
            {canCancel && <p className="mt-3 text-[12px] text-muted">You can cancel online until your lenses go into production.</p>}
          </Section>
        </div>
      </div>
    </div>
  );
}
