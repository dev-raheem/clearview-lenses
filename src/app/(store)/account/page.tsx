import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Bookmark, CheckCircle2, FileText, MapPin, Package, ShoppingBag } from "lucide-react";
import { AccountHeader, Section } from "@/components/account/ui";
import { OrderRow } from "@/components/account/order-row";
import { VerifyEmailBanner } from "@/components/account/resend-verification";
import { Button } from "@/components/ui/button";
import { EmptyState, Badge } from "@/components/ui/misc";
import { FormAlert } from "@/components/ui/form";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listOrdersForUser } from "@/lib/services/orders";
import { OPEN_STATUSES } from "@/lib/orders/status";

export const metadata: Metadata = { title: "Overview" };

const QUICK_LINKS = [
  { href: "/account/orders", label: "Track my orders", description: "Status, shipping and invoices", icon: Package },
  { href: "/account/prescriptions/new", label: "Add a prescription", description: "Enter values or upload a photo", icon: FileText },
  { href: "/account/addresses", label: "Delivery addresses", description: "Save addresses for quicker checkout", icon: MapPin },
  { href: "/account/saved", label: "Saved lenses", description: "Configurations you saved for later", icon: Bookmark },
];

export default async function AccountOverviewPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const sp = await searchParams;
  const [orders, corrections] = await Promise.all([
    listOrdersForUser(user.id),
    db.prescription.findMany({
      where: { userId: user.id, status: "REQUIRES_CORRECTION" },
      orderBy: { createdAt: "desc" },
      select: { id: true, reference: true, customerMessage: true },
      take: 5,
    }),
  ]);
  const firstName = user.name.trim().split(/\s+/)[0] || "there";
  const openOrders = orders.filter((o) => OPEN_STATUSES.includes(o.status)).length;
  const recent = orders.slice(0, 3);

  return (
    <div className="space-y-6">
      <AccountHeader title={`Hello, ${firstName}`} description={openOrders > 0 ? `You have ${openOrders} order${openOrders === 1 ? "" : "s"} in progress.` : "Welcome to your ClearView Lenses account."} />

      {sp.verified === "1" && user.emailVerified && (
        <FormAlert tone="success">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="size-4" aria-hidden /> Your email address has been verified.
          </span>
        </FormAlert>
      )}
      {!user.emailVerified && <VerifyEmailBanner email={user.email} />}

      {corrections.length > 0 && (
        <section className="rounded-[var(--radius-lg)] border border-warning/25 bg-white" aria-labelledby="rx-corrections">
          <div className="flex items-center gap-2.5 border-b border-warning/20 bg-warning-soft px-5 py-3.5">
            <AlertTriangle className="size-[18px] text-warning" aria-hidden />
            <h2 id="rx-corrections" className="text-sm font-semibold text-ink">
              {corrections.length === 1 ? "A prescription needs your attention" : `${corrections.length} prescriptions need your attention`}
            </h2>
          </div>
          <ul className="divide-y divide-line">
            {corrections.map((rx) => (
              <li key={rx.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {rx.reference} <Badge tone="warning" className="ml-1.5">Requires correction</Badge>
                  </p>
                  {rx.customerMessage && <p className="mt-1 text-sm text-ink-3">Optician&apos;s note: {rx.customerMessage}</p>}
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/account/prescriptions/${rx.id}/edit`}>Update prescription</Link>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Section
        title="Recent orders"
        action={
          orders.length > 0 ? (
            <Link href="/account/orders" className="inline-flex items-center gap-1 text-[13px] font-semibold text-gold-deep hover:text-ink">
              View all <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : undefined
        }
        className="[&>div:last-child]:p-0"
      >
        {recent.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<ShoppingBag />}
              title="No orders yet"
              description="When you order lenses, you can follow every step here – from prescription verification to delivery."
              action={
                <Button asChild>
                  <Link href="/lenses">Shop lenses</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((o) => (
              <li key={o.id}>
                <OrderRow order={o} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <div className="grid gap-3 sm:grid-cols-2">
        {QUICK_LINKS.map((q) => {
          const Icon = q.icon;
          return (
            <Link key={q.href} href={q.href} className="group flex items-center gap-4 rounded-[var(--radius-lg)] border border-line bg-white p-4 transition-colors hover:border-gold/50">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-deep">
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{q.label}</span>
                <span className="block text-[13px] text-muted">{q.description}</span>
              </span>
              <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
