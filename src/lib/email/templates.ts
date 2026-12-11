import { formatINR } from "@/lib/money";

export type EmailContext = {
  businessName: string;
  siteUrl: string;
  supportPhone?: string;
  supportEmail?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout(ctx: EmailContext, title: string, bodyHtml: string): string {
  const support = [ctx.supportPhone && `Call ${escapeHtml(ctx.supportPhone)}`, ctx.supportEmail && escapeHtml(ctx.supportEmail)]
    .filter(Boolean)
    .join(" · ");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#F8F7F4;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#171717">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F7F4;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #E9E5DB;border-radius:14px;overflow:hidden">
<tr><td style="background:#101010;padding:22px 28px">
<span style="font-size:18px;font-weight:700;letter-spacing:.08em;color:#ffffff">CLEARVIEW</span>
<span style="font-size:18px;font-weight:300;letter-spacing:.08em;color:#D8B45A"> LENSES</span>
</td></tr>
<tr><td style="padding:32px 28px 8px"><h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:#101010">${escapeHtml(title)}</h1>${bodyHtml}</td></tr>
<tr><td style="padding:20px 28px 28px;border-top:1px solid #E9E5DB;font-size:12px;color:#777777;line-height:1.6">
${escapeHtml(ctx.businessName)} · See Better. Live Better.<br>${support}
</td></tr></table></td></tr></table></body></html>`;
}

function p(text: string) {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#333">${text}</p>`;
}

function button(href: string, label: string) {
  return `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#101010;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;letter-spacing:.04em;padding:13px 22px;border-radius:8px">${escapeHtml(label)}</a></p>`;
}

type OrderSummary = {
  orderNumber: string;
  customerName: string;
  total: number;
  paymentMethod: "RAZORPAY" | "COD";
  items: { name: string; quantity: number; lineTotal: number; detail?: string }[];
  prescriptionPending?: boolean;
};

function itemsTable(order: OrderSummary) {
  const rows = order.items
    .map(
      (i) =>
        `<tr><td style="padding:10px 0;border-bottom:1px solid #F0ECE2;font-size:14px">${escapeHtml(i.name)} × ${i.quantity}${
          i.detail ? `<br><span style="color:#777;font-size:12px">${escapeHtml(i.detail)}</span>` : ""
        }</td><td align="right" style="padding:10px 0;border-bottom:1px solid #F0ECE2;font-size:14px;white-space:nowrap">${formatINR(i.lineTotal)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px">${rows}
<tr><td style="padding:12px 0;font-weight:700">Total</td><td align="right" style="padding:12px 0;font-weight:700">${formatINR(order.total)}</td></tr></table>`;
}

function orderUrl(ctx: EmailContext, orderNumber: string) {
  return `${ctx.siteUrl}/account/orders/${encodeURIComponent(orderNumber)}`;
}

export const templates = {
  welcome(ctx: EmailContext, d: { name: string }): RenderedEmail {
    const title = `Welcome to ${ctx.businessName}`;
    return {
      subject: title,
      html: layout(
        ctx,
        title,
        p(`Hi ${escapeHtml(d.name)},`) +
          p("Your account is ready. You can now save prescriptions, track orders and check out faster.") +
          button(`${ctx.siteUrl}/lenses`, "Explore lenses"),
      ),
      text: `Hi ${d.name}, your ${ctx.businessName} account is ready. Explore lenses: ${ctx.siteUrl}/lenses`,
    };
  },

  verifyEmail(ctx: EmailContext, d: { name: string; url: string }): RenderedEmail {
    const title = "Confirm your email address";
    return {
      subject: title,
      html: layout(ctx, title, p(`Hi ${escapeHtml(d.name)},`) + p("Please confirm your email address to secure your account.") + button(d.url, "Verify email") + p("This link expires in 1 hour.")),
      text: `Hi ${d.name}, confirm your email: ${d.url} (expires in 1 hour)`,
    };
  },

  passwordReset(ctx: EmailContext, d: { name: string; url: string }): RenderedEmail {
    const title = "Reset your password";
    return {
      subject: title,
      html: layout(
        ctx,
        title,
        p(`Hi ${escapeHtml(d.name)},`) +
          p("We received a request to reset your password. Use the button below to choose a new one.") +
          button(d.url, "Reset password") +
          p("If you didn't request this, you can safely ignore this email. The link expires in 1 hour."),
      ),
      text: `Reset your password: ${d.url} (expires in 1 hour). If you didn't request this, ignore this email.`,
    };
  },

  orderConfirmation(ctx: EmailContext, d: OrderSummary): RenderedEmail {
    const title = `Order ${d.orderNumber} confirmed`;
    const rx = d.prescriptionPending
      ? p("<strong>Prescription needed:</strong> please add your prescription from your account so our optician can verify it before your lenses are made.")
      : p("Our optician will verify your prescription before your lenses go into production.");
    return {
      subject: title,
      html: layout(
        ctx,
        title,
        p(`Hi ${escapeHtml(d.customerName)}, thank you for your order.`) +
          itemsTable(d) +
          p(d.paymentMethod === "COD" ? "Payment: Cash on Delivery." : "Payment: online (Razorpay).") +
          rx +
          button(orderUrl(ctx, d.orderNumber), "View order"),
      ),
      text: `Order ${d.orderNumber} confirmed. Total ${formatINR(d.total)}. Track: ${orderUrl(ctx, d.orderNumber)}`,
    };
  },

  paymentConfirmation(ctx: EmailContext, d: { orderNumber: string; customerName: string; amount: number }): RenderedEmail {
    const title = `Payment received for ${d.orderNumber}`;
    return {
      subject: title,
      html: layout(ctx, title, p(`Hi ${escapeHtml(d.customerName)},`) + p(`We have received your payment of <strong>${formatINR(d.amount)}</strong>.`) + button(orderUrl(ctx, d.orderNumber), "View order")),
      text: `Payment of ${formatINR(d.amount)} received for order ${d.orderNumber}.`,
    };
  },

  prescriptionReceived(ctx: EmailContext, d: { name: string; reference: string }): RenderedEmail {
    const title = "We've received your prescription";
    return {
      subject: title,
      html: layout(
        ctx,
        title,
        p(`Hi ${escapeHtml(d.name)},`) +
          p(`Your prescription <strong>${escapeHtml(d.reference)}</strong> has been received securely. A qualified optician will review it and contact you if anything needs clarification.`) +
          button(`${ctx.siteUrl}/account/prescriptions`, "View prescriptions"),
      ),
      text: `Prescription ${d.reference} received. An optician will review it shortly.`,
    };
  },

  prescriptionCorrection(ctx: EmailContext, d: { name: string; reference: string; message?: string | null }): RenderedEmail {
    const title = "Action needed on your prescription";
    return {
      subject: title,
      html: layout(
        ctx,
        title,
        p(`Hi ${escapeHtml(d.name)},`) +
          p(`Our optician needs a little more information about prescription <strong>${escapeHtml(d.reference)}</strong>.`) +
          (d.message ? `<blockquote style="margin:0 0 16px;padding:12px 16px;background:#F8F7F4;border-left:3px solid #D8B45A;font-size:14px;color:#333">${escapeHtml(d.message)}</blockquote>` : "") +
          button(`${ctx.siteUrl}/account/prescriptions`, "Update prescription"),
      ),
      text: `Prescription ${d.reference} needs correction. ${d.message ?? ""} Update it at ${ctx.siteUrl}/account/prescriptions`,
    };
  },

  prescriptionVerified(ctx: EmailContext, d: { name: string; reference: string }): RenderedEmail {
    const title = "Your prescription is verified";
    return {
      subject: title,
      html: layout(ctx, title, p(`Hi ${escapeHtml(d.name)},`) + p(`Prescription <strong>${escapeHtml(d.reference)}</strong> has been verified by our optician. Your lenses can now move into production.`)),
      text: `Prescription ${d.reference} verified.`,
    };
  },

  orderShipped(ctx: EmailContext, d: { orderNumber: string; customerName: string; carrier?: string | null; trackingNumber?: string | null; trackingUrl?: string | null }): RenderedEmail {
    const title = `Order ${d.orderNumber} is on its way`;
    const tracking = d.trackingNumber ? p(`Tracking: <strong>${escapeHtml(d.carrier ?? "Courier")} ${escapeHtml(d.trackingNumber)}</strong>`) : "";
    return {
      subject: title,
      html: layout(ctx, title, p(`Hi ${escapeHtml(d.customerName)},`) + p("Good news – your lenses have been dispatched.") + tracking + button(d.trackingUrl || orderUrl(ctx, d.orderNumber), "Track order")),
      text: `Order ${d.orderNumber} shipped. ${d.trackingNumber ? `Tracking ${d.trackingNumber}` : ""}`,
    };
  },

  orderDelivered(ctx: EmailContext, d: { orderNumber: string; customerName: string }): RenderedEmail {
    const title = `Order ${d.orderNumber} delivered`;
    return {
      subject: title,
      html: layout(ctx, title, p(`Hi ${escapeHtml(d.customerName)},`) + p("Your order has been delivered. We hope you enjoy clearer vision! If anything isn't right, just reply or WhatsApp us.") + button(orderUrl(ctx, d.orderNumber), "View order")),
      text: `Order ${d.orderNumber} delivered.`,
    };
  },

  orderCancelled(ctx: EmailContext, d: { orderNumber: string; customerName: string; reason?: string | null }): RenderedEmail {
    const title = `Order ${d.orderNumber} cancelled`;
    return {
      subject: title,
      html: layout(ctx, title, p(`Hi ${escapeHtml(d.customerName)},`) + p("Your order has been cancelled.") + (d.reason ? p(escapeHtml(d.reason)) : "") + p("If you paid online, any refund will be processed to the original payment method.")),
      text: `Order ${d.orderNumber} cancelled.`,
    };
  },

  staffInvite(ctx: EmailContext, d: { url: string; roleLabel: string }): RenderedEmail {
    const title = `You're invited to the ${ctx.businessName} admin`;
    return {
      subject: title,
      html: layout(ctx, title, p(`You have been invited to join the admin team as <strong>${escapeHtml(d.roleLabel)}</strong>.`) + button(d.url, "Accept invitation") + p("This invitation expires in 72 hours.")),
      text: `Accept your admin invitation (${d.roleLabel}): ${d.url}`,
    };
  },
};

export type TemplateName = keyof typeof templates;
