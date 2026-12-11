import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/store/catalog-view";
import { TrackOrderClient } from "@/components/store/track-order-client";

export const metadata: Metadata = {
  title: "Track Your Order",
  description: "Check the status of your lens order using your order number and the email or mobile number used at checkout.",
  alternates: { canonical: "/track-order" },
};

export default function TrackOrderPage() {
  return (
    <>
      <PageHero image="/images/photos/frames-rack.jpg" eyebrow="Order status" title="Track your order" description="Enter your order number and the email or mobile number you used at checkout." />
      <div className="container-page max-w-3xl py-12 sm:py-16">
        <TrackOrderClient />
        <p className="mt-8 text-center text-sm text-muted">
          Have an account?{" "}
          <Link href="/account/orders" className="font-semibold text-ink underline underline-offset-2">
            See all your orders
          </Link>
        </p>
      </div>
    </>
  );
}
