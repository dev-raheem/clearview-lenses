import { Badge } from "@/components/ui/misc";
import type { EnquiryStatus, EnquiryType, LensType, PaymentRecordStatus, ShipmentStatus } from "@/generated/prisma/enums";

export const PAYMENT_RECORD_LABELS: Record<PaymentRecordStatus, string> = {
  CREATED: "Created",
  AUTHORIZED: "Authorized",
  CAPTURED: "Captured",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

export function PaymentRecordBadge({ status }: { status: PaymentRecordStatus }) {
  const tone = status === "CAPTURED" ? "success" : status === "FAILED" ? "danger" : status === "AUTHORIZED" ? "info" : "neutral";
  return <Badge tone={tone}>{PAYMENT_RECORD_LABELS[status]}</Badge>;
}

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = { NEW: "New", CONTACTED: "Contacted", QUOTED: "Quoted", CLOSED: "Closed" };
export const ENQUIRY_TYPE_LABELS: Record<EnquiryType, string> = { QUOTE: "Quote request", CALLBACK: "Callback", CONTACT: "Contact form" };

export function EnquiryStatusBadge({ status }: { status: EnquiryStatus }) {
  const tone = status === "NEW" ? "gold" : status === "CONTACTED" ? "info" : status === "QUOTED" ? "success" : "neutral";
  return <Badge tone={tone}>{ENQUIRY_STATUS_LABELS[status]}</Badge>;
}

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  PENDING: "Not shipped",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  RETURNED: "Returned",
};

export const LENS_TYPE_LABELS: Record<LensType, string> = {
  SINGLE_VISION: "Single vision",
  PROGRESSIVE: "Progressive",
  OFFICE_DIGITAL: "Office / digital",
};
