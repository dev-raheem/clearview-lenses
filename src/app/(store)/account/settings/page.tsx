import type { Metadata } from "next";
import { CheckCircle2, MailWarning } from "lucide-react";
import { AccountHeader, Section } from "@/components/account/ui";
import { ProfileForm, PasswordForm } from "@/components/account/settings-forms";
import { ResendVerificationButton } from "@/components/account/resend-verification";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/services/settings";
import { whatsappLink } from "@/lib/whatsapp";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Settings" };

export default async function AccountSettingsPage() {
  const user = await requireUser("/account/settings");
  const [profile, settings] = await Promise.all([
    db.user.findUnique({ where: { id: user.id }, select: { marketingOptIn: true, createdAt: true } }),
    getSettings(),
  ]);
  const waLink = settings.whatsappNumber ? whatsappLink(settings.whatsappNumber) : null;

  return (
    <div className="space-y-6">
      <AccountHeader title="Account settings" description={profile ? `Member since ${formatDate(profile.createdAt)}` : undefined} />

      <Section title="Your details">
        <ProfileForm name={user.name} email={user.email} phone={user.phone} marketingOptIn={profile?.marketingOptIn ?? false} />
      </Section>

      <Section title="Email verification">
        {user.emailVerified ? (
          <p className="flex items-center gap-2 text-sm text-ink">
            <CheckCircle2 className="size-[18px] text-success" aria-hidden />
            {user.email} is verified.
          </p>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-ink">
              <MailWarning className="mt-0.5 size-[18px] shrink-0 text-warning" aria-hidden />
              <span>
                {user.email} is not verified yet. Verify it to receive order and prescription updates reliably.
              </span>
            </p>
            <ResendVerificationButton email={user.email} variant="outline" size="sm" />
          </div>
        )}
      </Section>

      <Section title="Password">
        <PasswordForm />
      </Section>

      <Section title="Delete your account">
        <p className="text-sm text-ink-3">
          To delete your account and personal data, please contact our support team from your registered email or phone number. We&apos;ll confirm your identity first. Some order records may need to be kept for legal and tax purposes.
        </p>
        {(settings.email || settings.phone || waLink) && (
          <div className="mt-4 flex flex-wrap gap-2">
            {settings.email && (
              <Button asChild variant="outline" size="sm">
                <a href={`mailto:${settings.email}?subject=${encodeURIComponent("Account deletion request")}`}>Email {settings.email}</a>
              </Button>
            )}
            {settings.phone && (
              <Button asChild variant="outline" size="sm">
                <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>Call {settings.phone}</a>
              </Button>
            )}
            {waLink && (
              <Button asChild variant="outline" size="sm">
                <a href={waLink} target="_blank" rel="noopener noreferrer">
                  WhatsApp us
                </a>
              </Button>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
