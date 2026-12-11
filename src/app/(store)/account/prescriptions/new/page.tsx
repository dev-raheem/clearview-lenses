import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { AccountHeader } from "@/components/account/ui";
import { NewPrescription } from "@/components/account/prescription-client";
import { safeNext } from "@/components/account/safe-next";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Add prescription" };

export default async function NewPrescriptionPage({ searchParams }: PageProps<"/account/prescriptions/new">) {
  const user = await requireUser("/account/prescriptions/new");
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next, "/account/prescriptions") : null;

  return (
    <div className="space-y-6">
      <AccountHeader
        back={next?.startsWith("/account/orders/") ? { href: next, label: "Back to order" } : { href: "/account/prescriptions", label: "My prescriptions" }}
        title="Add a prescription"
        description="Enter the values from your prescription or upload a clear photo or PDF of it."
      />
      <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-line bg-white p-4 text-[13px] text-ink-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-gold-deep" aria-hidden />
        <p>A qualified optician checks every prescription before your lenses are made. If anything is unclear, we&apos;ll contact you – we never guess your values.</p>
      </div>
      <div className="rounded-[var(--radius-lg)] border border-line bg-white p-5 sm:p-6">
        <NewPrescription defaults={{ customerName: user.name, phone: user.phone ?? "", email: user.email }} next={next} />
      </div>
    </div>
  );
}
