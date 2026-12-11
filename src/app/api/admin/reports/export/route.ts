import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { can, isStaffRole } from "@/lib/auth/permissions";
import { audit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { getOrdersForExport, getProductSalesForExport, rangeToSince } from "@/lib/services/admin/reports";
import { parseRange } from "@/lib/validation/admin/ops";
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/orders/status";
import { maskEmail, maskPhone } from "@/lib/utils";

/**
 * CSV export of report data. Authorised on the server (reports:view); contact details are masked
 * unless the user also holds customers:pii. Prescription data is never included.
 */

/** RFC 4180 quoting plus a guard against spreadsheet formula injection (=, +, -, @, tab, CR). */
function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(rows: unknown[][]): string {
  return `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const rupees = (paise: number) => (paise / 100).toFixed(2);
const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16).replace("T", " ");

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !isStaffRole(user.role) || !can(user.role, "reports:view")) {
    return NextResponse.json({ error: "You are not allowed to export reports." }, { status: 403 });
  }
  const limit = await rateLimit("admin-report-export", user.id, { limit: 30, windowSeconds: 600 });
  if (!limit.allowed) return NextResponse.json({ error: "Too many exports. Try again shortly." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });

  const params = request.nextUrl.searchParams;
  const type = params.get("type") ?? "orders";
  if (type !== "orders" && type !== "products") return NextResponse.json({ error: "Unknown export type." }, { status: 400 });
  const range = parseRange(params.get("range"));
  const { since } = rangeToSince(range);
  const pii = can(user.role, "customers:pii");

  let body: string;
  let rowCount: number;
  if (type === "orders") {
    const orders = await getOrdersForExport(since);
    rowCount = orders.length;
    body = csv([
      ["Order number", "Placed (IST)", "Order status", "Payment status", "Payment method", "Items", "Subtotal (INR)", "Discount (INR)", "Shipping (INR)", "Total (INR)", "Coupon", "Customer", "Phone", "Email", "City", "Pincode"],
      ...orders.map((o) => [
        o.orderNumber,
        ist(o.createdAt),
        ORDER_STATUS_LABELS[o.status],
        PAYMENT_STATUS_LABELS[o.paymentStatus],
        o.paymentMethod === "COD" ? "Cash on Delivery" : "Online (Razorpay)",
        o._count.items,
        rupees(o.subtotal),
        rupees(o.discount),
        rupees(o.shippingFee),
        rupees(o.total),
        o.couponCode ?? "",
        o.shipName,
        pii ? o.shipPhone : maskPhone(o.shipPhone),
        pii ? o.shipEmail : maskEmail(o.shipEmail),
        o.shipCity,
        o.shipPincode,
      ]),
    ]);
  } else {
    const products = await getProductSalesForExport(since);
    rowCount = products.length;
    body = csv([
      ["SKU", "Product", "Brand", "Order lines", "Units sold", "Item sales (INR)"],
      ...products.map((p) => [p.sku, p.name, p.brand, p.lines, p.quantity, rupees(p.revenue)]),
    ]);
  }

  await audit({ actorId: user.id, action: "report.exported", entityType: "report", entityId: type, metadata: { type, range, rows: rowCount, piiIncluded: type === "orders" && pii }, ipAddress: clientIp(request.headers) });

  const filename = `clearview-${type}-${range}-${ist(new Date()).slice(0, 10)}.csv`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
