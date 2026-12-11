import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Thumb } from "./thumb";
import { OrderStatusBadge } from "@/components/admin/ui";
import { Badge } from "@/components/ui/misc";
import { formatINR } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";

export type OrderRowData = {
  orderNumber: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  total: number;
  createdAt: Date;
  items: { productName: string; quantity: number; imageUrl: string | null }[];
};

export function OrderRow({ order }: { order: OrderRowData }) {
  const first = order.items[0];
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);
  const awaitingPayment = order.paymentMethod === "RAZORPAY" && (order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED") && !["CANCELLED", "RETURNED", "REFUNDED"].includes(order.status);
  return (
    <Link href={`/account/orders/${order.orderNumber}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-cream/60">
      <Thumb src={first?.imageUrl} className="size-14" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-display text-sm font-bold text-ink">{order.orderNumber}</span>
          <OrderStatusBadge status={order.status} />
          {awaitingPayment && <Badge tone="warning">Payment due</Badge>}
        </span>
        <span className="mt-1 block truncate text-[13px] text-ink-3">
          {first ? first.productName : "Order"}
          {order.items.length > 1 ? ` + ${order.items.length - 1} more` : ""}
        </span>
        <span className="mt-0.5 block text-[12.5px] text-muted">
          {formatDate(order.createdAt)} · {itemCount} item{itemCount === 1 ? "" : "s"}
        </span>
      </span>
      <span className="text-right">
        <span className="block font-display text-[15px] font-bold text-ink">{formatINR(order.total)}</span>
        <ChevronRight className="ml-auto mt-1 size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}
