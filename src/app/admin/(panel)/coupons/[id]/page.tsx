import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CouponDeleteButton, CouponForm } from "@/components/admin/catalog-coupon-form";
import { DataTable, OrderStatusBadge, PageHeader, StatCard, type Column } from "@/components/admin/ui";
import { Badge, Card, CardHeader } from "@/components/ui/misc";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { formatINR } from "@/lib/money";
import { couponState, getCouponDetail } from "@/lib/services/admin/coupons";
import { formatDateTime } from "@/lib/utils";
import { toIstInput } from "@/lib/validation/admin/coupons";
import { deleteCoupon, saveCoupon } from "../actions";

export const metadata: Metadata = { title: "Edit coupon" };

type Redemption = NonNullable<Awaited<ReturnType<typeof getCouponDetail>>>["redemptions"][number];

export default async function CouponPage(props: PageProps<"/admin/coupons/[id]">) {
  const user = await requireStaff("coupons:read");
  const { id } = await props.params;
  const detail = await getCouponDetail(id);
  if (!detail) notFound();
  const { coupon, redemptions, totalDiscount } = detail;
  const canWrite = can(user.role, "coupons:write");
  const canSeeOrders = can(user.role, "orders:read");
  const state = couponState(coupon);
  const redeemed = coupon._count.redemptions > 0 || coupon.usedCount > 0;

  const columns: Column<Redemption>[] = [
    {
      key: "order",
      header: "Order",
      cell: (r) =>
        canSeeOrders ? (
          <Link href={`/admin/orders/${r.order.id}`} className="font-mono font-semibold text-ink hover:underline">
            {r.order.orderNumber}
          </Link>
        ) : (
          <span className="font-mono">{r.order.orderNumber}</span>
        ),
    },
    { key: "customer", header: "Customer", cell: (r) => (canSeeOrders ? r.order.shipName : "—") },
    { key: "status", header: "Order status", cell: (r) => <OrderStatusBadge status={r.order.status} /> },
    { key: "total", header: "Order total", align: "right", cell: (r) => formatINR(r.order.total) },
    { key: "discount", header: "Discount", align: "right", cell: (r) => <span className="font-medium text-success">−{formatINR(r.discountAmount)}</span> },
    { key: "date", header: "Redeemed", cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.createdAt)}</span> },
  ];

  return (
    <>
      <PageHeader
        title={coupon.code}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={state.tone}>{state.label}</Badge>
            <span>Created {formatDateTime(coupon.createdAt)}</span>
          </span>
        }
        back={{ href: "/admin/coupons", label: "Coupons" }}
        actions={canWrite && (!redeemed || coupon.isActive) ? <CouponDeleteButton action={deleteCoupon.bind(null, coupon.id)} redeemed={redeemed} code={coupon.code} /> : null}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Times used" value={`${coupon.usedCount}${coupon.usageLimit !== null ? ` / ${coupon.usageLimit}` : ""}`} />
        <StatCard label="Orders with this coupon" value={coupon._count.redemptions} />
        <StatCard label="Total discount given" value={formatINR(totalDiscount)} tone="gold" />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <CouponForm
            action={saveCoupon.bind(null, coupon.id)}
            isNew={false}
            canWrite={canWrite}
            defaults={{
              code: coupon.code,
              description: coupon.description ?? "",
              discountType: coupon.discountType,
              discountValue: coupon.discountValue,
              minOrderValue: coupon.minOrderValue,
              maxDiscount: coupon.maxDiscount,
              startsAt: toIstInput(coupon.startsAt),
              expiresAt: toIstInput(coupon.expiresAt),
              usageLimit: coupon.usageLimit,
              perUserLimit: coupon.perUserLimit,
              isActive: coupon.isActive,
            }}
          />
        </div>
        <div className="xl:col-span-2">
          <Card>
            <CardHeader title="Redemption history" description={redemptions.length === 100 ? "Latest 100 redemptions" : undefined} />
            <div className="p-3">
              <DataTable columns={columns} rows={redemptions} rowKey={(r) => r.id} empty="This coupon has not been used yet." className="border-0" />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
