import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";
import { AccountHeader } from "@/components/account/ui";
import { OrderRow } from "@/components/account/order-row";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth/session";
import { listOrdersForUser } from "@/lib/services/orders";

export const metadata: Metadata = { title: "Orders" };

export default async function AccountOrdersPage() {
  const user = await requireUser("/account/orders");
  const orders = await listOrdersForUser(user.id);

  return (
    <div>
      <AccountHeader title="My orders" description="Follow each order from prescription verification to delivery." />
      {orders.length === 0 ? (
        <EmptyState
          icon={<Package />}
          title="You haven't placed any orders yet"
          description="Choose your lenses, add your prescription and we'll take care of the rest."
          action={
            <Button asChild>
              <Link href="/lenses">Shop lenses</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-white">
          {orders.map((o) => (
            <li key={o.id}>
              <OrderRow order={o} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
