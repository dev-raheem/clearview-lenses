import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { requireStaff } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { paiseToRupees } from "@/lib/money";
import { integrationStatus, loadSettingsForForm } from "@/lib/services/admin/settings";
import { PageHeader } from "@/components/admin/ui";
import { Card, CardHeader } from "@/components/ui/misc";
import { saveSettingsAction } from "./actions";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

function StatusRow({ label, ok, okText = "Configured", badText = "Not configured", detail }: { label: string; ok: boolean; okText?: string; badText?: string; detail?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium text-ink">{label}</p>
        {detail && <div className="mt-0.5 text-[12.5px] text-muted">{detail}</div>}
      </div>
      <span className={`inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold ${ok ? "text-success" : "text-warning"}`}>
        {ok ? <CheckCircle2 className="size-4" /> : <CircleAlert className="size-4" />}
        {ok ? okText : badText}
      </span>
    </div>
  );
}

export default async function SettingsPage() {
  const actor = await requireStaff("settings:write");
  const [s, status] = await Promise.all([loadSettingsForForm(), Promise.resolve(integrationStatus())]);

  return (
    <>
      <PageHeader title="Settings" description="Business details, payments, policies and storefront trust signals." />

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <SettingsForm
          action={saveSettingsAction}
          razorpayConfigured={status.razorpayKeys}
          initial={{
            businessName: s.businessName,
            tagline: s.tagline,
            logoUrl: s.logoUrl,
            phone: s.phone,
            whatsappNumber: s.whatsappNumber,
            email: s.email,
            address: s.address,
            serviceLocations: s.serviceLocations,
            currency: s.currency,
            taxRate: s.taxRate,
            pricesIncludeTax: s.pricesIncludeTax,
            gstin: s.gstin,
            onlinePaymentEnabled: s.onlinePaymentEnabled,
            codEnabled: s.codEnabled,
            codMaxOrderRupees: s.codMaxOrderValue === null ? null : paiseToRupees(s.codMaxOrderValue),
            returnPolicy: s.returnPolicy,
            warrantyInfo: s.warrantyInfo,
            warrantyMonths: s.warrantyMonths,
            prescriptionRetentionDays: s.prescriptionRetentionDays,
            trustBadges: s.trustBadges.map((b) => ({ key: b.key, title: b.title, subtitle: b.subtitle ?? "", enabled: b.enabled ?? true })),
            socialLinks: s.socialLinks,
            footerAbout: s.footerAbout,
          }}
        />

        <aside className="space-y-6 xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader title="Integrations" description="Read-only. Secrets are set in the server environment and are never displayed." />
            <div className="divide-y divide-line">
              <StatusRow label="Razorpay API keys" ok={status.razorpayKeys} okText={status.razorpayKeyMode === "live" ? "Live mode" : status.razorpayKeyMode === "test" ? "Test mode" : "Configured"} />
              <StatusRow label="Razorpay webhook secret" ok={status.razorpayWebhookSecret} detail="Needed to confirm payments server-side." />
              <div className="px-5 py-3">
                <p className="text-sm font-medium text-ink">Webhook URL</p>
                <p className="mt-1 break-all rounded-[var(--radius-md)] bg-cream px-2.5 py-1.5 font-mono text-[12px] text-ink-3">{status.webhookUrl}</p>
                <p className="mt-1 text-[12px] text-muted">Add this URL in the Razorpay dashboard webhooks, using the same secret as RAZORPAY_WEBHOOK_SECRET.</p>
              </div>
              <StatusRow label="Email delivery" ok={status.emailProvider === "Resend"} okText="Resend" badText={status.emailProvider} />
              <StatusRow label="Prescription file storage" ok okText={status.storageDriver} />
              <StatusRow label="Scheduled jobs secret" ok={status.cronSecret} detail="Protects the daily prescription retention job." />
            </div>
          </Card>

          {can(actor.role, "shipping:write") && (
            <Card className="p-5 text-sm text-muted">
              Shipping fees, the free-shipping threshold and serviceable PIN codes are managed in{" "}
              <Link href="/admin/shipping" className="font-semibold text-ink underline-offset-2 hover:underline">
                Shipping
              </Link>
              .
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
