import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ShippingSettingsForm } from "@/components/admin/catalog-shipping-form";
import { DataTable, OrderStatusBadge, PageHeader, type Column } from "@/components/admin/ui";
import { Card, CardHeader } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { DEFAULT_SETTINGS } from "@/lib/services/settings";
import { formatDateTime } from "@/lib/utils";
import { saveShippingSettings } from "./actions";

export const metadata: Metadata = { title: "Shipping" };

async function getActiveShipments() {
  return db.order.findMany({
    where: { status: { in: ["SHIPPED", "OUT_FOR_DELIVERY"] } },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      shipName: true,
      shipCity: true,
      shipPincode: true,
      updatedAt: true,
      shipment: { select: { carrier: true, trackingNumber: true, trackingUrl: true, shippedAt: true } },
    },
  });
}
type Row = Awaited<ReturnType<typeof getActiveShipments>>[number];

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export default async function ShippingPage() {
  const user = await requireStaff("shipping:write");
  const canSeeOrders = can(user.role, "orders:read");
  const [settings, shipments] = await Promise.all([
    db.storeSettings.findUnique({ where: { id: "default" }, select: { shippingFee: true, freeShippingThreshold: true, serviceLocations: true, serviceablePincodePrefixes: true, codEnabled: true, codMaxOrderValue: true } }),
    getActiveShipments(),
  ]);
  const defaults = settings ?? {
    shippingFee: DEFAULT_SETTINGS.shippingFee,
    freeShippingThreshold: DEFAULT_SETTINGS.freeShippingThreshold,
    serviceLocations: DEFAULT_SETTINGS.serviceLocations,
    serviceablePincodePrefixes: DEFAULT_SETTINGS.serviceablePincodePrefixes,
    codEnabled: DEFAULT_SETTINGS.codEnabled,
    codMaxOrderValue: DEFAULT_SETTINGS.codMaxOrderValue,
  };

  const columns: Column<Row>[] = [
    {
      key: "order",
      header: "Order",
      cell: (o) =>
        canSeeOrders ? (
          <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold text-ink hover:underline">
            {o.orderNumber}
          </Link>
        ) : (
          <span className="font-mono font-semibold">{o.orderNumber}</span>
        ),
    },
    {
      key: "customer",
      header: "Deliver to",
      cell: (o) => (
        <div className="whitespace-nowrap">
          <p className="text-ink">{o.shipName}</p>
          <p className="text-[12px] text-muted">
            {o.shipCity} · {o.shipPincode}
          </p>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} /> },
    { key: "carrier", header: "Carrier", cell: (o) => o.shipment?.carrier ?? <span className="text-muted">Not set</span> },
    {
      key: "tracking",
      header: "Tracking",
      cell: (o) => {
        const url = safeHttpUrl(o.shipment?.trackingUrl);
        const number = o.shipment?.trackingNumber;
        if (!number && !url) return <span className="text-muted">Not set</span>;
        return url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-[12.5px] text-ink hover:underline">
            {number ?? "Track"} <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ) : (
          <span className="font-mono text-[12.5px]">{number}</span>
        );
      },
    },
    { key: "shipped", header: "Shipped", cell: (o) => <span className="whitespace-nowrap">{formatDateTime(o.shipment?.shippedAt ?? null)}</span> },
  ];

  return (
    <>
      <PageHeader title="Shipping" description="Delivery charges, service area and cash-on-delivery rules, plus orders currently in transit." />
      <Card>
        <CardHeader title="Delivery settings" description="Applied on the server to every cart and checkout." />
        <ShippingSettingsForm action={saveShippingSettings} defaults={defaults} />
      </Card>

      <section className="mt-10 space-y-3">
        <div>
          <h2 className="text-lg font-bold text-ink">Active shipments</h2>
          <p className="text-[13px] text-muted">Orders that are shipped or out for delivery. Update tracking and status from the order page.</p>
        </div>
        <DataTable columns={columns} rows={shipments} rowKey={(o) => o.id} empty="No orders are in transit right now." />
      </section>
    </>
  );
}
