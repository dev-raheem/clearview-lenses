"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { ImageUploader, SubmitButton, useFormAction } from "@/components/admin/client";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/misc";
import { Checkbox, Field, FieldError, FormAlert, Input, Label, Textarea } from "@/components/ui/form";
import type { ActionResult } from "@/lib/actions/result";

export type SettingsFormValues = {
  businessName: string;
  tagline: string;
  logoUrl: string | null;
  phone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  serviceLocations: string[];
  currency: string;
  taxRate: number;
  pricesIncludeTax: boolean;
  gstin: string | null;
  onlinePaymentEnabled: boolean;
  codEnabled: boolean;
  /** Rupees, for display. */
  codMaxOrderRupees: number | null;
  returnPolicy: string;
  warrantyInfo: string;
  warrantyMonths: number | null;
  prescriptionRetentionDays: number;
  trustBadges: { key: string; title: string; subtitle: string; enabled: boolean }[];
  socialLinks: { instagram?: string; facebook?: string; youtube?: string; x?: string };
  footerAbout: string;
};

type Badge = SettingsFormValues["trustBadges"][number];

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="space-y-5 p-5">{children}</div>
    </Card>
  );
}

export function SettingsForm({ action, initial, razorpayConfigured }: { action: (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>; initial: SettingsFormValues; razorpayConfigured: boolean }) {
  const { formAction, fieldError, state } = useFormAction(action);
  const [codEnabled, setCodEnabled] = React.useState(initial.codEnabled);
  const [onlineEnabled, setOnlineEnabled] = React.useState(initial.onlinePaymentEnabled);
  const [badges, setBadges] = React.useState<(Badge & { uid: string })[]>(() => initial.trustBadges.map((b, i) => ({ ...b, uid: `b${i}` })));
  const err = fieldError;

  const updateBadge = (uid: string, patch: Partial<Badge>) => setBadges((bs) => bs.map((b) => (b.uid === uid ? { ...b, ...patch } : b)));
  const addBadge = () => {
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    setBadges((bs) => [...bs, { uid: id, key: `badge-${id}`, title: "", subtitle: "", enabled: false }]);
  };

  return (
    <form action={formAction} className="space-y-6 pb-24">
      {state && !state.ok && state.fieldErrors && <FormAlert>{state.error}</FormAlert>}

      <Section title="Business profile" description="Shown in the header, footer, emails and invoices.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Business name" name="businessName" error={err("businessName")} required>
            {(p) => <Input {...p} defaultValue={initial.businessName} maxLength={80} />}
          </Field>
          <Field label="Tagline" name="tagline" error={err("tagline")}>
            {(p) => <Input {...p} defaultValue={initial.tagline} maxLength={120} />}
          </Field>
        </div>
        <div>
          <Label>Logo</Label>
          <ImageUploader name="logo" initial={initial.logoUrl ? [initial.logoUrl] : []} multiple={false} scope="content" />
        </div>
      </Section>

      <Section title="Contact" description="Used for customer support, the WhatsApp button and order emails.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone" name="phone" error={err("phone")}>
            {(p) => <Input {...p} type="tel" defaultValue={initial.phone} maxLength={20} placeholder="+91 98765 43210" />}
          </Field>
          <Field label="WhatsApp number" name="whatsappNumber" error={err("whatsappNumber")} hint="Include the country code, e.g. 91 98765 43210">
            {(p) => <Input {...p} type="tel" defaultValue={initial.whatsappNumber} maxLength={20} />}
          </Field>
          <Field label="Support email" name="email" error={err("email")}>
            {(p) => <Input {...p} type="email" defaultValue={initial.email} maxLength={120} />}
          </Field>
          <Field label="Service locations" name="serviceLocations" error={err("serviceLocations")} hint="One city or area per line">
            {(p) => <Textarea {...p} defaultValue={initial.serviceLocations.join("\n")} rows={3} />}
          </Field>
        </div>
        <Field label="Store address" name="address" error={err("address")}>
          {(p) => <Textarea {...p} defaultValue={initial.address} maxLength={300} rows={2} />}
        </Field>
      </Section>

      <Section title="Currency & tax">
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Currency" name="currency" hint="Prices are stored and charged in Indian Rupees.">
            {(p) => <Input {...p} name={undefined} value={`${initial.currency} (₹)`} readOnly disabled />}
          </Field>
          <Field label="GST rate (%)" name="taxRate" error={err("taxRate")}>
            {(p) => <Input {...p} type="number" inputMode="decimal" step="0.01" min={0} max={28} defaultValue={initial.taxRate} />}
          </Field>
          <Field label="GSTIN" name="gstin" error={err("gstin")} hint="Printed on invoices when set">
            {(p) => <Input {...p} defaultValue={initial.gstin ?? ""} maxLength={15} className="font-mono uppercase" />}
          </Field>
        </div>
        <Checkbox name="pricesIncludeTax" defaultChecked={initial.pricesIncludeTax} label="Product prices already include GST" />
      </Section>

      <Section title="Payments" description="Payment keys live in the server environment and are never shown here.">
        <div className="space-y-3">
          <Checkbox
            name="onlinePaymentEnabled"
            checked={onlineEnabled}
            onChange={(e) => setOnlineEnabled(e.target.checked)}
            label={
              <>
                <span className="font-semibold text-ink">Online payment (Razorpay)</span> – UPI, cards, net banking and wallets
              </>
            }
          />
          <FieldError>{err("onlinePaymentEnabled")}</FieldError>
          {onlineEnabled && !razorpayConfigured && <FormAlert tone="warning">Razorpay keys are not configured, so online payment cannot be offered at checkout yet.</FormAlert>}
          <Checkbox name="codEnabled" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} label={<span className="font-semibold text-ink">Cash on delivery</span>} />
        </div>
        {codEnabled && (
          <Field label="Maximum order value for COD (₹)" name="codMaxOrderValue" error={err("codMaxOrderValue")} hint="Leave empty for no limit" className="sm:max-w-xs">
            {(p) => <Input {...p} type="number" inputMode="decimal" min={0} step="1" defaultValue={initial.codMaxOrderRupees ?? ""} />}
          </Field>
        )}
        {!codEnabled && <input type="hidden" name="codMaxOrderValue" value={initial.codMaxOrderRupees ?? ""} />}
      </Section>

      <Section title="Returns & warranty" description="Shown on product pages and at checkout. Describe only what the business actually offers.">
        <Field label="Return policy summary" name="returnPolicy" error={err("returnPolicy")} hint="The full policy lives in Pages & Content › return-policy">
          {(p) => <Textarea {...p} defaultValue={initial.returnPolicy} maxLength={5000} rows={4} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-[1fr_200px]">
          <Field label="Warranty information" name="warrantyInfo" error={err("warrantyInfo")}>
            {(p) => <Textarea {...p} defaultValue={initial.warrantyInfo} maxLength={3000} rows={3} />}
          </Field>
          <Field label="Warranty (months)" name="warrantyMonths" error={err("warrantyMonths")} hint="Empty = no warranty claimed">
            {(p) => <Input {...p} type="number" min={0} max={120} step={1} defaultValue={initial.warrantyMonths ?? ""} />}
          </Field>
        </div>
      </Section>

      <Section title="Prescription retention" description="How long prescription files and values are kept after upload. After this, files are deleted and values cleared, unless linked to an open order.">
        <Field label="Retention period (days)" name="prescriptionRetentionDays" error={err("prescriptionRetentionDays")} hint="Between 30 and 3650 days. Applies to prescriptions uploaded after you save." className="sm:max-w-xs">
          {(p) => <Input {...p} type="number" min={30} max={3650} step={1} defaultValue={initial.prescriptionRetentionDays} />}
        </Field>
      </Section>

      <Section title="Trust badges" description="Only enabled badges are shown on the storefront. Enable a badge only if the claim is true and the business can fulfil it.">
        <input type="hidden" name="trustBadges" value={JSON.stringify(badges.map((b) => ({ key: b.key, title: b.title, subtitle: b.subtitle, enabled: b.enabled })))} />
        {badges.length === 0 && <p className="text-sm text-muted">No trust badges configured.</p>}
        <div className="space-y-3">
          {badges.map((b, i) => (
            <div key={b.uid} className="grid gap-3 rounded-[var(--radius-md)] border border-line bg-cream/40 p-3 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-start">
              <div className="pt-2.5">
                <Checkbox checked={b.enabled} onChange={(e) => updateBadge(b.uid, { enabled: e.target.checked })} label="Show" />
              </div>
              <div>
                <Input value={b.title} onChange={(e) => updateBadge(b.uid, { title: e.target.value })} maxLength={40} placeholder="Title, e.g. 100% original lenses" aria-label={`Badge ${i + 1} title`} aria-invalid={err(`trustBadges.${i}.title`) ? true : undefined} />
                <FieldError>{err(`trustBadges.${i}.title`)}</FieldError>
              </div>
              <div>
                <Input value={b.subtitle} onChange={(e) => updateBadge(b.uid, { subtitle: e.target.value })} maxLength={80} placeholder="Subtitle (optional)" aria-label={`Badge ${i + 1} subtitle`} />
                <FieldError>{err(`trustBadges.${i}.subtitle`)}</FieldError>
              </div>
              <Button type="button" variant="ghost" size="icon" className="text-danger" onClick={() => setBadges((bs) => bs.filter((x) => x.uid !== b.uid))} aria-label={`Remove badge ${i + 1}`}>
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
        {badges.length < 8 && (
          <Button type="button" variant="outline" size="sm" onClick={addBadge}>
            <Plus /> Add badge
          </Button>
        )}
      </Section>

      <Section title="Social & footer">
        <div className="grid gap-5 sm:grid-cols-2">
          {(["instagram", "facebook", "youtube", "x"] as const).map((k) => (
            <Field key={k} label={k === "x" ? "X (Twitter)" : k[0].toUpperCase() + k.slice(1)} name={`socialLinks.${k}`} error={err(`socialLinks.${k}`)}>
              {(p) => <Input {...p} type="url" defaultValue={initial.socialLinks[k] ?? ""} placeholder="https://" maxLength={300} />}
            </Field>
          ))}
        </div>
        <Field label="Footer “about” text" name="footerAbout" error={err("footerAbout")} hint="A short description shown in the footer">
          {(p) => <Textarea {...p} defaultValue={initial.footerAbout} maxLength={600} rows={3} />}
        </Field>
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur lg:left-64">
        <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-8">
          <p className="mr-auto hidden text-[12.5px] text-muted sm:block">Changes apply to the storefront immediately after saving.</p>
          <SubmitButton>Save settings</SubmitButton>
        </div>
      </div>
    </form>
  );
}
