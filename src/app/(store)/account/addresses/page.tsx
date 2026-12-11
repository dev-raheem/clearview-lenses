import type { Metadata } from "next";
import { AccountHeader } from "@/components/account/ui";
import { AddressManager } from "@/components/account/address-manager";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Addresses" };

const MAX_ADDRESSES = 10;

export default async function AccountAddressesPage() {
  const user = await requireUser("/account/addresses");
  const addresses = await db.address.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    select: { id: true, label: true, fullName: true, phone: true, line1: true, line2: true, landmark: true, city: true, state: true, pincode: true, isDefault: true },
  });

  return (
    <div>
      <AccountHeader title="Delivery addresses" description="Your default address is pre-filled at checkout." />
      <AddressManager addresses={addresses} max={MAX_ADDRESSES} />
    </div>
  );
}
