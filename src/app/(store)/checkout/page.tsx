import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getPricedCart } from "@/lib/services/cart";
import { getSettings } from "@/lib/services/settings";
import { isRazorpayConfigured } from "@/lib/env";
import { formatINR } from "@/lib/money";
import { Skeleton } from "@/components/ui/misc";
import { FormAlert } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { CheckoutForm } from "@/components/store/checkout-form";
import { OrderSummaryRows } from "@/components/store/order-summary";
import { imageFit } from "@/lib/utils";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

async function Checkout() {
  const user = await requireUser("/checkout");
  const [cart, settings, addresses] = await Promise.all([
    getPricedCart(),
    getSettings(),
    db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], take: 10 }),
  ]);
  if (!cart || cart.lines.length === 0) redirect("/cart");

  const blocked = cart.blockingIssues.length > 0 || (cart.coupon !== null && !cart.coupon.ok);
  const total = cart.totals.total;
  const online = settings.onlinePaymentEnabled && isRazorpayConfigured();
  const codAllowed = settings.codEnabled && (settings.codMaxOrderValue === null || total <= settings.codMaxOrderValue);
  const codNote = settings.codEnabled && !codAllowed && settings.codMaxOrderValue !== null ? `Cash on Delivery is available for orders up to ${formatINR(settings.codMaxOrderValue)}.` : null;
  const prefixes = settings.serviceablePincodePrefixes.filter(Boolean);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">
      <div>
        {blocked ? (
          <div className="space-y-4">
            <FormAlert tone="warning">
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {cart.blockingIssues[0] ?? cart.coupon?.message ?? "Please review your cart."}
              </span>
            </FormAlert>
            <Button asChild variant="outline">
              <Link href="/cart">Back to cart</Link>
            </Button>
          </div>
        ) : (
          <>
            {codNote && !online && <div className="mb-5"><FormAlert tone="warning">{codNote}</FormAlert></div>}
            <CheckoutForm
              idempotencyKey={randomUUID()}
              email={user.email}
              name={user.name}
              phone={user.phone ?? ""}
              addresses={addresses.map((a) => ({ id: a.id, label: a.label, fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode, isDefault: a.isDefault }))}
              payment={{ online, cod: codAllowed, codNote, onlineNote: null }}
              serviceableNote={`We currently deliver in ${settings.serviceLocations.join(", ")}${prefixes.length ? ` (PIN codes starting ${prefixes.join(", ")})` : ""}.`}
              total={formatINR(total)}
            />
          </>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-28" aria-label="Order summary">
        <div className="rounded-[var(--radius-xl)] border border-line bg-cream p-6">
          <h2 className="font-display text-lg font-bold">Your order</h2>
          <ul className="mt-5 space-y-4">
            {cart.lines.map((l) => (
              <li key={l.id} className="flex gap-3">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-white">
                  {l.product?.imageUrl && <Image src={l.product.imageUrl} alt="" fill sizes="56px" className={imageFit(l.product.imageUrl, "p-1.5")} />}
                  <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-white">{l.quantity}</span>
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-semibold text-ink">{l.product?.name}</p>
                  <p className="truncate text-xs text-muted">{[l.index?.name, l.coating?.name].filter(Boolean).join(" · ")}</p>
                  <p className="text-xs text-muted">{l.prescription ? `Prescription ${l.prescription.reference}` : l.product?.requiresPrescription ? "Prescription: add after ordering" : ""}</p>
                </div>
                <p className="text-sm font-semibold">{formatINR(l.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-line pt-5">
            <OrderSummaryRows totals={cart.totals} taxRate={settings.taxRate} pricesIncludeTax={settings.pricesIncludeTax} />
          </div>
          {cart.coupon?.ok && <p className="mt-3 text-xs text-success">Coupon {cart.coupon.code} applied</p>}
        </div>
        <p className="flex items-start gap-2 px-2 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          Your lenses go into production only after your prescription is verified{online ? " and payment is confirmed" : ""}.
        </p>
      </aside>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <div className="container-page py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Checkout</h1>
      <div className="mt-8">
        <Suspense
          fallback={
            <div className="grid gap-10 lg:grid-cols-[1fr_380px]" aria-busy="true">
              <Skeleton className="h-[560px] rounded-[var(--radius-xl)]" />
              <Skeleton className="h-80 rounded-[var(--radius-xl)]" />
            </div>
          }
        >
          <Checkout />
        </Suspense>
      </div>
    </div>
  );
}
