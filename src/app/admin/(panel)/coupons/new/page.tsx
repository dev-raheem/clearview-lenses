import type { Metadata } from "next";
import { CouponForm } from "@/components/admin/catalog-coupon-form";
import { PageHeader } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth/session";
import { saveCoupon } from "../actions";

export const metadata: Metadata = { title: "New coupon" };

export default async function NewCouponPage() {
  await requireStaff("coupons:write");
  return (
    <div className="max-w-3xl">
      <PageHeader title="New coupon" back={{ href: "/admin/coupons", label: "Coupons" }} />
      <CouponForm
        action={saveCoupon.bind(null, null)}
        isNew
        canWrite
        defaults={{ code: "", description: "", discountType: "PERCENT", discountValue: null, minOrderValue: 0, maxDiscount: null, startsAt: "", expiresAt: "", usageLimit: null, perUserLimit: 1, isActive: true }}
      />
    </div>
  );
}
