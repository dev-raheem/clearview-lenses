import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, ArrowRight, Lock, ShieldCheck, ShoppingBag } from "lucide-react";
import { getPricedCart } from "@/lib/services/cart";
import { getActiveCatalog } from "@/lib/services/catalog";
import { getSettings } from "@/lib/services/settings";
import { getCurrentUser } from "@/lib/auth/session";
import { listPrescriptionsForUser } from "@/lib/services/prescriptions";
import { PRESCRIPTION_STATUS_LABELS } from "@/lib/orders/status";
import { formatINR } from "@/lib/money";
import { formatDiopter, imageFit } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { FormAlert } from "@/components/ui/form";
import { ConfigSelect, CouponForm, PrescriptionPicker, QuantityControl, RemoveButton } from "@/components/store/cart-client";
import { OrderSummaryRows } from "@/components/store/order-summary";

export const metadata: Metadata = { title: "Your Cart", robots: { index: false } };

async function CartContents() {
  const [cart, user, settings, catalog] = await Promise.all([getPricedCart(), getCurrentUser(), getSettings(), getActiveCatalog()]);

  if (!cart || cart.lines.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBag className="size-6" />}
        title="Your cart is empty"
        description="Find the right lenses for your prescription – or let our lens finder recommend them."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/lenses">Shop lenses</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/lens-finder">Lens finder</Link>
            </Button>
          </div>
        }
      />
    );
  }

  const saved = user
    ? (await listPrescriptionsForUser(user.id))
        .filter((p) => p.status !== "REJECTED")
        .slice(0, 10)
        .map((p) => ({ id: p.id, label: `${p.reference} – ${p.rightSph === null && p.leftSph === null ? "uploaded file" : `R ${formatDiopter(p.rightSph)} / L ${formatDiopter(p.leftSph)}`}` }))
    : [];
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const defaults = user ? { customerName: user.name, phone: user.phone ?? "", email: user.email } : undefined;
  const canCheckout = cart.blockingIssues.length === 0 && !(cart.coupon && !cart.coupon.ok);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">
      <section aria-label="Cart items">
        <ul className="divide-y divide-line rounded-[var(--radius-xl)] border border-line bg-white">
          {cart.lines.map((line) => {
            const product = line.product ? byId.get(line.product.id) : undefined;
            const opts = (kind: "INDEX" | "COATING") =>
              (product?.options ?? [])
                .filter((o) => o.kind === kind && o.isActive)
                .map((o) => {
                  const delta = o.priceDelta ?? o.defaultPriceDelta;
                  return { id: o.lensOptionId, label: `${o.name}${delta ? ` (+${formatINR(delta)})` : ""}` };
                });
            return (
              <li key={line.id} className="grid gap-4 p-5 sm:grid-cols-[96px_1fr] sm:p-6" data-testid="cart-line">
                <div className="relative size-24 overflow-hidden rounded-[var(--radius-md)] bg-cream">
                  {line.product?.imageUrl && <Image src={line.product.imageUrl} alt="" fill sizes="96px" className={imageFit(line.product.imageUrl, "p-2")} />}
                </div>
                <div className="min-w-0 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      {line.product ? (
                        <>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-deep">
                            {line.product.brandName} · {line.product.lensTypeLabel}
                          </p>
                          <Link href={`/lenses/${line.product.slug}`} className="mt-0.5 block font-display font-bold text-ink hover:underline">
                            {line.product.name}
                          </Link>
                        </>
                      ) : (
                        <p className="font-semibold text-ink">Unavailable lens</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-display font-bold text-ink">{formatINR(line.lineTotal)}</p>
                      {line.quantity > 1 && <p className="text-xs text-muted">{formatINR(line.unitPrice)} each</p>}
                    </div>
                  </div>
                  {line.product && (
                    <div className="flex flex-wrap gap-2">
                      <ConfigSelect itemId={line.id} kind="INDEX" value={line.index?.id ?? null} otherValue={line.coating?.id ?? null} options={opts("INDEX")} />
                      <ConfigSelect itemId={line.id} kind="COATING" value={line.coating?.id ?? null} otherValue={line.index?.id ?? null} options={opts("COATING")} />
                    </div>
                  )}
                  {line.product?.requiresPrescription && (
                    <PrescriptionPicker
                      itemId={line.id}
                      current={line.prescription ? { id: line.prescription.id, reference: line.prescription.reference, statusLabel: PRESCRIPTION_STATUS_LABELS[line.prescription.status] } : null}
                      saved={saved}
                      signedIn={!!user}
                      defaults={defaults}
                    />
                  )}
                  {line.issues.map((issue) => (
                    <p key={issue} className="flex items-start gap-2 text-xs text-danger">
                      <AlertTriangle className="mt-px size-3.5 shrink-0" /> {issue}
                    </p>
                  ))}
                  {line.requiresQuote && line.product && (
                    <Link href={`/lenses/${line.product.slug}`} className="inline-block text-xs font-semibold text-ink underline underline-offset-2">
                      Request a price confirmation →
                    </Link>
                  )}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    {line.product ? <QuantityControl itemId={line.id} quantity={line.quantity} /> : <span />}
                    <RemoveButton itemId={line.id} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <Link href="/lenses" className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink">
          ← Continue shopping
        </Link>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-28" aria-label="Order summary">
        <div className="rounded-[var(--radius-xl)] border border-line bg-cream p-6">
          <h2 className="font-display text-lg font-bold">Order summary</h2>
          <div className="mt-5">
            <OrderSummaryRows totals={cart.totals} taxRate={settings.taxRate} pricesIncludeTax={settings.pricesIncludeTax} />
          </div>
          <div className="mt-5">
            <CouponForm applied={cart.coupon} />
          </div>
          {cart.blockingIssues.length > 0 && (
            <div className="mt-4">
              <FormAlert tone="warning">Please resolve the issues in your cart before checkout.</FormAlert>
            </div>
          )}
          {cart.prescriptionsMissing > 0 && cart.blockingIssues.length === 0 && (
            <p className="mt-4 text-xs leading-relaxed text-muted">
              {cart.prescriptionsMissing} lens{cart.prescriptionsMissing > 1 ? "es" : ""} without a prescription – you can add it after ordering. Production starts once it&apos;s verified.
            </p>
          )}
          {canCheckout ? (
            <Button asChild size="lg" className="mt-5 w-full">
              <Link href={user ? "/checkout" : "/login?next=/checkout"} data-testid="checkout-link">
                <Lock /> {user ? "Proceed to checkout" : "Sign in to checkout"} <ArrowRight />
              </Link>
            </Button>
          ) : (
            <Button size="lg" className="mt-5 w-full" disabled>
              Proceed to checkout
            </Button>
          )}
          {!user && (
            <p className="mt-3 text-center text-xs text-muted">
              New here?{" "}
              <Link href="/register?next=/checkout" className="font-semibold text-ink underline underline-offset-2">
                Create an account
              </Link>{" "}
              – your cart is kept.
            </p>
          )}
        </div>
        <p className="flex items-start gap-2 px-2 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          Prices are recalculated securely at checkout. Your prescription is verified by an optician before your lenses are made.
        </p>
      </aside>
    </div>
  );
}

export default function CartPage() {
  return (
    <div className="container-page py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Your cart</h1>
      <div className="mt-8">
        <Suspense
          fallback={
            <div className="grid gap-10 lg:grid-cols-[1fr_380px]" aria-busy="true">
              <Skeleton className="h-80 rounded-[var(--radius-xl)]" />
              <Skeleton className="h-80 rounded-[var(--radius-xl)]" />
            </div>
          }
        >
          <CartContents />
        </Suspense>
      </div>
    </div>
  );
}
