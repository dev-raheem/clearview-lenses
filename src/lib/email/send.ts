import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { maskEmail } from "@/lib/utils";
import { templates, type EmailContext, type RenderedEmail, type TemplateName } from "./templates";

type TemplateArgs<T extends TemplateName> = Parameters<(typeof templates)[T]>[1];

export type SendEmailInput<T extends TemplateName> = {
  to: string;
  template: T;
  data: TemplateArgs<T>;
  userId?: string | null;
  related?: { type: string; id: string };
};

async function emailContext(): Promise<EmailContext> {
  const settings = await db.storeSettings.findUnique({ where: { id: "default" } }).catch(() => null);
  return {
    businessName: settings?.businessName || "ClearView Lenses",
    siteUrl: (env().NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
    supportPhone: settings?.phone || undefined,
    supportEmail: settings?.email || undefined,
  };
}

async function deliverViaResend(to: string, email: RenderedEmail): Promise<{ id?: string }> {
  const e = env();
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: e.EMAIL_FROM, to: [to], subject: email.subject, html: email.html, text: email.text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend responded ${res.status}: ${body.slice(0, 200)}`);
  }
  const json = (await res.json().catch(() => ({}))) as { id?: string };
  return { id: json.id };
}

/** Development only: writes the email to ./storage/dev-mail so it can be opened from /dev/mailbox. */
async function deliverToDevMailbox(to: string, template: string, email: RenderedEmail) {
  const dir = path.resolve(/* turbopackIgnore: true */ env().STORAGE_LOCAL_ROOT, /* turbopackIgnore: true */ "dev-mail");
  await mkdir(dir, { recursive: true });
  const file = `${Date.now()}-${template}.json`;
  await writeFile(path.join(dir, file), JSON.stringify({ to, subject: email.subject, html: email.html, text: email.text, at: new Date().toISOString() }));
}

/**
 * Sends a transactional email. Never throws: failures are recorded on the Notification row
 * so the business flow (order placement, password reset…) is never blocked by email delivery.
 */
export async function sendEmail<T extends TemplateName>(input: SendEmailInput<T>): Promise<{ ok: boolean }> {
  let notificationId: string | null = null;
  try {
    const ctx = await emailContext();
    const render = templates[input.template] as (c: EmailContext, d: TemplateArgs<T>) => RenderedEmail;
    const email = render(ctx, input.data);
    const e = env();
    const provider = e.EMAIL_PROVIDER === "resend" && e.RESEND_API_KEY ? "resend" : "console";

    const notification = await db.notification.create({
      data: {
        template: input.template,
        recipient: input.to,
        subject: email.subject,
        provider,
        userId: input.userId ?? null,
        relatedType: input.related?.type,
        relatedId: input.related?.id,
      },
    });
    notificationId = notification.id;

    if (provider === "resend") {
      const result = await deliverViaResend(input.to, email);
      await db.notification.update({ where: { id: notification.id }, data: { status: "SENT", providerMessageId: result.id, sentAt: new Date() } });
      return { ok: true };
    }

    if (e.NODE_ENV === "production") {
      await db.notification.update({ where: { id: notification.id }, data: { status: "SKIPPED", error: "No email provider configured" } });
      console.warn(`[email] skipped ${input.template} → ${maskEmail(input.to)} (no provider configured)`);
      return { ok: false };
    }

    await deliverToDevMailbox(input.to, input.template, email);
    await db.notification.update({ where: { id: notification.id }, data: { status: "SENT", sentAt: new Date() } });
    console.info(`[email:dev] ${input.template} → ${maskEmail(input.to)} (open /dev/mailbox)`);
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[email] failed ${input.template} → ${maskEmail(input.to)}: ${message}`);
    if (notificationId) {
      await db.notification.update({ where: { id: notificationId }, data: { status: "FAILED", error: message.slice(0, 500) } }).catch(() => undefined);
    }
    return { ok: false };
  }
}
